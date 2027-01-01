#!/usr/bin/env bash
# On a virtual phone with the test copy installed: shares a made-up receipt into CricSplit, the way a UPI app would, and checks it
# arrives, is read, and survives Android closing the app. Run by .github/workflows/share-check.yml.
set -euo pipefail
PKG=com.cricsplit.app.beta
BAD=""
ACT="$PKG/.MainActivity"
fail() { echo "::error::$1"; adb logcat -d -t 400 | grep -iE "ReactNativeJS|FATAL|SharedPicture|tflite|mlkit|Permission Denial|UriGrants" | tail -80 || true; exit 1; }

takes() { local list; list=$(adb shell "cmd package query-activities --brief -a android.intent.action.SEND -t '$1'"); grep -q "$PKG" <<<"$list"; }
for t in image/png image/jpeg image/jpg 'image/*'; do takes "$t" || fail "CricSplit isn't in the Share list for $t"; done
for t in application/pdf text/plain video/mp4; do takes "$t" && fail "CricSplit is in the Share list for $t"; done
echo "Share list: pictures only. Good."

adb push test/receipt.png /sdcard/Pictures/receipt.png >/dev/null
adb shell cmd media_scanner scan /sdcard/Pictures/receipt.png >/dev/null 2>&1 || adb shell content call --uri content://media --method scan_file --arg /sdcard/Pictures/receipt.png >/dev/null 2>&1 || true
ID=""
for _ in $(seq 20); do
  ID=$(adb shell content query --uri content://media/external/images/media --projection _id:_display_name 2>/dev/null | tr -d '\r' | sed -n 's/.*_id=\([0-9]*\), _display_name=receipt.png.*/\1/p' | head -1)
  [ -n "$ID" ] && break; sleep 2
done
[ -n "$ID" ] || fail "the test picture didn't reach the phone's gallery"
# Lent for this one share, the way a UPI app does it: CricSplit has no right of its own to the gallery here.
share() { adb shell am start -W -a android.intent.action.SEND -t image/png -d "content://media/external/images/media/$ID" --eu android.intent.extra.STREAM "content://media/external/images/media/$ID" --grant-read-uri-permission -n "$ACT"; }
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml | sed 's/&quot;/"/g' || true; }
waits_for() { for _ in $(seq 40); do S=$(screen); grep -q "$1" <<<"$S" && return 0; sleep 2; done; grep -o '{"status"[^}]*}*' <<<"$S" || echo "$S" | grep -o 'text="[^"]*"' | sort -u | head -40; return 1; }

share
waits_for '"opening"\|"picture"\|"problem"' || fail "shared with the app closed: the picture didn't arrive"
waits_for '"picture"' || fail "the picture arrived but couldn't be opened"
echo "Read: $(grep -o '{"status".*}' <<<"$S" | cut -c1-900 || true)"
grep -q "412345678901" <<<"$S" || { BAD=1; echo "::error::the UTR wasn't read"; adb logcat -d | grep -iE "SharedPicture|mlkit|tflite|Caused by|DynamiteModule|ReactNativeJS" | tail -60 || true; }
if grep -q '\[50000\]' <<<"$S"; then echo "The amount was read."; else echo "::warning::The amount wasn't read from the made-up receipt (the box then shows what's owed)."; fi
share
waits_for '"id":2' || fail "shared with the app open: the second picture didn't arrive"
waits_for '"picture"' || fail "shared with the app open: the second picture couldn't be opened"
echo "Shared with the app open. Good."
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell am kill $PKG; sleep 2
adb shell pidof $PKG >/dev/null && echo "::warning::Android kept the app running, so the next step proves less."
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
waits_for '"picture"' || fail "Android closed the app during the login and the picture was lost"
echo "Still waiting after Android closed the app. Good."
[ -z "$BAD" ] || exit 1
