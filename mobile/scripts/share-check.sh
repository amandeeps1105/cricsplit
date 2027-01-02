#!/usr/bin/env bash
# On a virtual phone, with the test copy talking to the local test server (e2e/stack): a stand-in payment app shares a made-up
# receipt; he logs in, submits it, and the payment must arrive with its picture. Also Back, and the keyboard.
# Run by .github/workflows/share-check.yml. Needs PGHOST etc. for the last look in the database.
set -uo pipefail
PKG=com.cricsplit.app.beta
SENDER=com.cricsplit.sender
BAD=""
SHOTS=${SHOTS:-/tmp/shots}; mkdir -p "$SHOTS"
S=""
shot() { adb exec-out screencap -p > "$SHOTS/$1.png" || true; }
# A small copy of a picture in the log itself, as text.
show() { python3 -c "import sys,io,base64; from PIL import Image; i=Image.open(sys.argv[1]).convert('RGB'); i.thumbnail((300,660)); b=io.BytesIO(); i.save(b,'JPEG',quality=45); print('PICTURE '+sys.argv[2]+' '+base64.b64encode(b.getvalue()).decode())" "$SHOTS/$1.png" "$1" || true; }
bad() { BAD=1; echo "::error::$1"; shot "bad-$RANDOM"; }
fail() {
  bad "$1"; grep -o 'text="[^"]*"' <<<"$S" | sort -u | head -40
  adb logcat -d | grep -iE "ReactNativeJS|FATAL|SharedPicture|Permission Denial" | tail -60 || true
  exit 1
}
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml | sed 's/&quot;/"/g' || true; }
waits_for() { for _ in $(seq "${2:-40}"); do S=$(screen); grep -qE "$1" <<<"$S" && return 0; sleep 2; done; return 1; }
# "left top right bottom" of the box with this testID
where() { S=$(screen); grep -oE "resource-id=\"$1\"[^>]*bounds=\"[^\"]*\"" <<<"$S" | head -1 | grep -oE '\[[0-9,-]+\]\[[0-9,-]+\]' | tr -c '0-9\n-' ' '; }
tap() { local b; b=($(where "$1")); [ ${#b[@]} -ge 4 ] || fail "no \"$1\" on the screen"; adb shell input tap $(((b[0] + b[2]) / 2)) $(((b[1] + b[3]) / 2)); sleep 1; }
up() { adb shell input swipe 540 1500 540 900 400; sleep 1; }
# The box must be wholly above the keyboard.
above_keyboard() {
  sleep 2
  local b top; b=($(where "$1")); shot "keyboard-$1"; show "keyboard-$1"
  top=$(adb shell dumpsys window | grep -iE 'type=(itype_)?ime.*frame=.*visible=true' | grep -oE 'frame=\[[0-9]+,[0-9]+\]' | head -1 | grep -oE '[0-9]+\]$' | tr -d ']')
  echo "keyboard from ${top:-?}, \"$1\" ends at ${b[3]:-?}"
  [ -n "$top" ] || { bad "the keyboard didn't open for $1"; return; }
  [ "${#b[@]}" -ge 4 ] && [ $((top - b[3])) -ge 40 ] && [ $((b[3] - b[1])) -gt 60 ] || bad "the keyboard covers $1"
}
in_front() { adb shell dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity|ResumedActivity:" | head -1; }
send() { adb shell am force-stop $SENDER; adb shell am start -W -n $SENDER/.Main --es mode "$1" >/dev/null; }
# CricSplit in a window of its own, and only one of it.
own_window() {
  local all ours theirs
  all=$(adb shell dumpsys activity activities | grep -E '\* Hist' | grep -oE 'com\.cricsplit\.[a-z.]*/[^ ]* t[0-9]+' | sort -u); echo "$all"
  ours=$(grep "$PKG" <<<"$all" | grep -oE 't[0-9]+$' | sort -u); theirs=$(grep "$SENDER" <<<"$all" | grep -oE 't[0-9]+$' | sort -u)
  grep -q ShareActivity <<<"$all" && bad "$1: the door stayed open"
  [ -n "$ours" ] && [ "$ours" != "$theirs" ] && [ "$(wc -l <<<"$ours")" = 1 ] || bad "$1: CricSplit opened inside the payment app's window"
}

takes() { local list; list=$(adb shell "cmd package query-activities --brief -a android.intent.action.SEND -t '$1'"); grep -q "$PKG" <<<"$list"; }
for t in image/png image/jpeg image/jpg 'image/*'; do takes "$t" || fail "CricSplit isn't in the Share list for $t"; done
for t in application/pdf text/plain video/mp4; do if takes "$t"; then fail "CricSplit is in the Share list for $t"; fi; done
L=$(adb shell "cmd package query-activities --brief -a android.intent.action.SEND -t image/png" | grep "$PKG"); echo "$L"
[ "$(wc -l <<<"$L")" = 1 ] && grep -q ShareActivity <<<"$L" || fail "CricSplit should be in the Share list once, through ShareActivity"
echo "Share list: pictures only, once. Good."

adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null || true   # from Android 13
adb shell settings put secure show_ime_with_hard_keyboard 1

echo "== 1. Shared with the app closed, not logged in"
send plain
waits_for '"opening"|"picture"|"problem"' || fail "the picture didn't arrive"
waits_for '"picture"' || fail "the picture arrived but couldn't be opened"
echo "Read: $(grep -o '{"status".*}' <<<"$S" | cut -c1-600)"
grep -q "412345678901" <<<"$S" || bad "the UTR wasn't read"
own_window "shared"
adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am kill $PKG; sleep 2
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
waits_for '"picture"' || fail "Android closed the app during the login and the picture was lost"
echo "Still waiting after Android closed the app. Good."

echo "== 2. Log in: the picture is next"
sleep 6   # the opening animation, then the number box takes the keyboard by itself
tap phone-input; above_keyboard phone-input
for _ in $(seq 12); do adb shell input keyevent KEYCODE_DEL; done
adb shell input text 9000000003; sleep 1; adb shell input keyevent KEYCODE_ENTER
waits_for 'resource-id="code-input"' || fail "no code screen"
adb shell input text 123456; sleep 1; adb shell input keyevent KEYCODE_ENTER
waits_for 'resource-id="shared-amount"' 60 || fail "the screenshot wasn't there after logging in"
shot shared; show shared

echo "== 3. Fill in and submit"
tap shared-amount; adb shell input text 1; sleep 1; adb shell input keyevent KEYCODE_DEL; above_keyboard shared-amount
adb shell input keyevent KEYCODE_BACK; sleep 1
waits_for 'resource-id="shared-amount"' 5 || fail "closing the keyboard left the screen"
up; tap how-gpay; tap utr; above_keyboard utr
adb shell input keyevent KEYCODE_BACK; sleep 1; up; up
b=($(where submit-payment)); [ ${#b[@]} -ge 4 ] || fail "no submit button"
shot before-submit
adb shell input swipe $((b[0] + 60)) $(((b[1] + b[3]) / 2)) $((b[2] - 10)) $(((b[1] + b[3]) / 2)) 700
waits_for 'In Review' 30 || fail "submitting failed"
shot submitted; show submitted
N=$(psql -d cricsplit_e2e -Atc "select count(*) from payments p join profiles r on r.id = p.player_id where r.full_name = 'Rahul Sharma' and p.status = 'claimed' and p.proof_added_at is not null and p.paid_at > now() - interval '5 minutes'")
[ "$N" = 1 ] && echo "The payment is In Review with its screenshot. Good." || fail "the payment isn't in the database with its screenshot ($N)"

echo "== 4. Back goes to the payment app"
for mode in result plain result plain result plain; do
  send $mode
  waits_for 'resource-id="shared-picture"' || fail "shared with the app open ($mode): the picture didn't arrive"
  own_window "$mode"
  if [ $mode = result ]; then tap back; else adb shell input keyevent KEYCODE_BACK; fi
  sleep 3; F=$(in_front); echo "$mode, in front after Back: $F"; shot "back-$mode"
  grep -q "$SENDER" <<<"$F" || bad "Back ($mode) didn't return to the payment app"
  adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3; S=$(screen)
  grep -q "$PKG" <<<"$S" || bad "CricSplit didn't open again"
  if grep -q 'resource-id="shared-' <<<"$S"; then
    grep -oE 'resource-id="[a-z-]+"' <<<"$S" | sort -u | tr '\n' ' '; shot "old-$mode"; show "old-$mode"
    sleep 3; S=$(screen)
    if grep -q 'resource-id="shared-' <<<"$S"; then bad "the old picture came back"; else echo "::warning::the old picture was still there for a moment ($mode)"; fi
  fi
done
echo "== 5. Every login starts on Home (owner, 2 Jan 2027)"
SCHEME=cricsplitbeta
TEAM=$(psql -d cricsplit_e2e -Atc "select m.team_id from team_members m join profiles r on r.id = m.player_id where r.full_name = 'Rahul Sharma' limit 1")
log_in() {
  waits_for 'resource-id="phone-input"' 30 || fail "no login screen ($1)"
  tap phone-input; for _ in $(seq 12); do adb shell input keyevent KEYCODE_DEL; done
  adb shell input text "$2"; sleep 1; adb shell input keyevent KEYCODE_ENTER
  waits_for 'resource-id="code-input"' || fail "no code screen ($1)"
  adb shell input text 123456; sleep 1; adb shell input keyevent KEYCODE_ENTER
  waits_for 'resource-id="(home-screen|welcome-tour|pay-screen|shared-screen)"' 60 || fail "nothing opened after the login ($1)"
  sleep 4; # The first-visit tour stands over Home. After typing with keys, Android 11 takes the first tap only to leave "keys" mode.
  for _ in 1 2 3; do S=$(screen); grep -q 'resource-id="tour-skip"' <<<"$S" || break; echo "tour-skip at $(where tour-skip)"; tap tour-skip; done
  sleep 3; S=$(screen); shot "login-$1"; show "login-$1"
  if grep -q 'resource-id="home-screen"' <<<"$S" && ! grep -qE 'resource-id="(pay-screen|shared-screen)"' <<<"$S"; then echo "Home after the login ($1). Good."; else bad "the login didn't start on Home ($1)"; fi
}
# The app is started by a link to a Pay page, he logs out there, and someone else logs in.
adb shell am force-stop $PKG
adb shell am start -W -a android.intent.action.VIEW -d "$SCHEME://team/$TEAM/pay" $PKG >/dev/null; sleep 8
S=$(screen); shot link-pay; show link-pay; grep -q 'resource-id="pay-screen"' <<<"$S" || bad "the link didn't open the Pay page"
adb shell am start -W -a android.intent.action.VIEW -d "$SCHEME://team/$TEAM" $PKG; sleep 5; S=$(screen); shot link-open-app; show link-open-app
if grep -q 'resource-id="pay-screen"' <<<"$S"; then bad "a link tapped while the app was open didn't open its page"; fi
tap tab-profile; waits_for 'resource-id="more-menu"' 20 || fail "Profile didn't open"
tap more-menu; waits_for 'resource-id="log-out"' 10 || fail "the menu didn't open"
tap log-out; waits_for 'android:id/button1' 10 && tap android:id/button1
log_in after-a-link 9000000002
# The app opened by that link, closed by Android, not logged in.
adb shell pm clear $PKG >/dev/null; adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell am start -W -a android.intent.action.VIEW -d "$SCHEME://team/$TEAM/pay" $PKG >/dev/null; sleep 8
log_in link-before-login 9000000003

[ -z "$BAD" ] && echo "All good."; [ -z "$BAD" ]
