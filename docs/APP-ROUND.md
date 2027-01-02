# The next app round: everything waiting for the app

Every app change in one place, done together in one `02 · Mobile app` chat, then one Android build.
The website and database already do all of this (on cricsplit.com); the app only needs its screens and calls.
Start the chat with: `Read CricSplit-START-HERE and docs/APP-ROUND.md. Build the app round on beta; explain first, don't start until I say GO.`

Last updated: 17 Dec 2026, evening (0.5.3 built and on the owner's phone; **0.5.4** on `beta`: real glass on the Android tab bar, section 11).

## Progress (app round, started 3 Dec 2026)
Built in six batches on `beta`, each checked and pushed; **one Android build at the end** (owner). A new chat continues
from the first batch not marked done.
- Owner's decisions (3 Dec): save the QR with expo-media-library (as below); **include** Warn / Hold / Ban / Lift in
  the app's Admin (4b); login code expiry wording **5 minutes** in both the app and the Feature Guide (section 5).
- **Batch 1, paying by QR (4g, 4e reference/note, 4h): done on `beta`.** `mobile/src/components/PayByQr.tsx` (QR drawn
  with react-native-qrcode-svg, captioned picture via react-native-view-shot, saved with expo-media-library asking only
  to add photos); Pay screen, Hand over, Pay players back; reference and note; UTR optional; nothing preselected;
  notify-due after finalize; Record a payment Cash | UPI; Admin → Messages `match_due` label. Removed `UpiApps`,
  `appPayLink`, `UPI_APPS`, `appsFor`, `public/upi-apps/` and expo-intent-launcher.
- **Batch 2, account safety (4, 4b without the admin parts): done on `beta`.** Login check in `mobile/src/lib/session.tsx`
  (`checkLogin`: after login and on coming back to the front; `ended` or a 401 signs out this phone, no message; no
  internet never locks out); `email-check` gate and screen (`mobile/src/app/email-check.tsx`, `EmailCodeCheck`); admin
  screens ask for the email code after the WhatsApp code (`admin_check.email_ok`); hold strip (`HoldStrip`, `my_standing`);
  Profile → Your logins (`mobile/src/app/account/logins.tsx`, `otherLoginsLabel` moved to `shared/login.ts`); junk numbers
  refused at login; delete screen "Signing up again". Add player allowance and "Not on WhatsApp" moved to batch 3.
- **Batch 3, team and players (3, 4f, 4i, 4j captain part, add player, "Not on WhatsApp"): done on `beta`.** Squad cards
  rebuilt (`mobile/src/app/team/[id]/squad.tsx`): picture 48, `VerifiedBadge` and the ⋮ `PlayerMenu`
  (`mobile/src/components/PlayerMenu.tsx`; each change asks first in a dialog), masked number · types, Form, Last seen
  (`team_last_seen`), chips only for roles and warnings, "Not on WhatsApp"; Add player limits and pause
  (`add_player_allowance`); "verified" wording on the team page and squad count; `touch_last_seen` with the login check;
  `LIMITS`/`HINTS` on every form (welcome, profile, new team, new/edit match, costs, admin names); new/edit match need
  the opponent and ground (`checkText` in the app's actions). The menu's **Report** item comes with batch 4.
- **Batch 4, reports and disputes (4c): done on `beta`.** Report screen `mobile/src/app/report.tsx` (`?payment=` /
  `?match=` / `?player=`; `report_target`, `raise_report`, reasons and words from `shared/reports.ts`, note required
  for "Something else"); `ReportLink` under each of Your payments (Pay screen and Payments tab) and at the foot of the
  match; Report in every player ⋮ menu; Profile → Your reports (`mobile/src/app/account/reports.tsx`, Take it back);
  Disputes list on team payments (`team_disputes`); bell: `/profile/reports` opens Your reports, icons for
  `dispute_raised` and `report_closed`. Admin Needs attention "Report" was already in the app.
- **Batch 5, Payments tab, Notifications, Last seen, Admin (1, 2, 4j, admin parts): done on `beta`.** Paid-for lines
  (`my_payment_matches`, `paidForLabel`) on the Payments tab and Pay screen; Notifications: unseen announcements pinned
  under From CricSplit, seen ones in Earlier by date, `mark_announcements_seen` on opening (up to 10, from the database);
  privacy notice `privacyNow(last_seen_shared())`; Admin: "Players verified", "Active this week N of M", fourth switch
  `last_seen_captains`, People `lastSeenText` + `PLAYER_SORTS` + "Warned, held, banned or flagged" + **Warn / Hold / Ban /
  Lift** with history (`adminSetStanding`, `admin_standings`, `admin_player_standing`; emails by the daily run), Teams
  "Needs a captain" and "not verified", Messages ticks + 30-day totals + `failReason` (moved to `shared/whatsapp.ts`).
- **Batch 6, real phones and small checks (4d, 5): done on `beta`.** Always left to right (`withLeftToRight` in
  `mobile/app.config.ts`: Android `supportsRtl=false`; `I18nManager.allowRTL(false)` at start-up); no signal on a save
  says "You're offline, so this wasn't saved…" (`OFFLINE`/`isNetworkError` in `shared/errors.ts`, used by the app's
  actions, `api()` and uploads; the website's `ActionForm` uses the same words); large text: body text grows up to 1.6x,
  buttons, chips, fields and labels 1.4x, big amounts 1.3x, tab labels 1.3x (`TEXT_SCALE` in pavilion); login code
  wording "expires in 5 minutes" in the app and on the website (owner, 3 Dec); app version **0.5.0**.
- **4k, a treasurer needs a UPI ID: done on `beta` (5 Dec).** Squad ⋮ (captain): a greyed "Make treasurer" with the
  reason and **Remind on WhatsApp** (`upiReminderText`; verified players), or "hasn't logged in yet"; `PlayerMenu` items
  can be `disabled` with a `note` and an `action`. Team screen: the gold note to the collector ("Add your UPI ID…" →
  Profile) or to the captain about his treasurer (Remind on WhatsApp, Pick another treasurer). Tests: `squad.test.tsx`,
  `team.test.tsx`.
- **4l, payment screenshot: done on `beta` (5 Dec).** `mobile/src/lib/proof.ts` (gallery only; first bytes checked with
  `sniffImage`; SHA-256 of the original with **expo-crypto ~58.0.9** (new, needs the build); shrunk to 1600 px JPG with
  expo-image-manipulator; multipart to `/api/v1/payments/screenshot` with the player's login; `discardProof`,
  `replaceProof`, `proofLinks` (5-minute links) straight to the database). `mobile/src/components/Proof.tsx`:
  `ProofPicker`, `ProofView` (thumbnail or link; full screen on black, pinch to zoom, drag, double-tap to reset; a fresh
  link on every open), `MyProof`. Pay screen (screenshot first, "Can't upload? Enter the UTR instead", submit needs a
  screenshot or a 12-digit UTR; `claimPayment` sends `p_proof`), Your payments on the Pay screen and Payments tab, team
  Payments (thumbnail next to Approve via `proofThumbs` in `loadTeamPayments`, No screenshot, Screenshot changed,
  History link / deleted), Report a problem (`payment_has_proof` → the share tick box, `p_share_proof`). Tests:
  `proof.test.ts`, `payments.test.tsx`, `reports.test.tsx`, `actions.test.ts`.
- **4m, recording with a screenshot, check box, For which match?, match link: done on `beta` (5 Dec).** Words in
  `shared/record.ts` (`OpenDue`, `matchLabel`, `whereItGoes`, `openMatches`, `openMatchLabel`, `recordCheckText`; the
  website's `RecordForms.tsx` re-exports the first three). `RecordCheck` modal (stays up with Saving…). Record a payment:
  match picker from `team_open_dues` (`openDues`), players narrowed and amount filled, optional screenshot for the
  picked player (dropped when another is picked), the check with Counts for and the older-match / In Review warnings.
  Pay players back: cards ("Add UPI screenshot (optional)", the check before Mark paid by UPI / Paid in cash) and the
  other-amount form. Match screen: `match_proofs` → "View screenshot" (numbered when several). `recordPayment` sends
  `p_proof` (UPI only). Tests: `payments.test.tsx`, `match.test.tsx`, `shared/record.test.ts`.
- **App version 0.5.2** (with the 12 pm time fix from section 8 and cross-spawn 7.1.2).
- **Next (owner):** build 0.5.2 and test on the phone (section 9).

### Round 0.5.3 (started 15 Dec 2026): four batches on `beta`, then one build
- **Batch 1, money and payments (4t, 4v, 4w, 4x, 4y, 4z without the bottom bar): done on `beta` (15 Dec).** Recording
  goes through `/api/v1/payments/record`; UPI pay-back needs the screenshot; Admin switches `advance_open` and
  `reverse_open`; Pay back waits for team money (`PayBackList`, team Dues); dues-by-match chips (`DuesByMatch.tsx`);
  who pays you back (team note, Home line, match screen); History match line, 10 at a time, Reverse rule; Record a
  payment only for players who owe; bell from `unseen_announcement` (`cs-bell-seen` gone); `PlayerName` card on
  History and In Review. Help opens an answer with `/help?q=<id>`.
- **Batch 2, match screen and costs (4r, 4s, 4u, 4q): done on `beta` (15 Dec).** Match screen: one **Match costs**
  list (two lines: split, Paid by), finalized costs open to "How the split works" (`ExplainedCost` in
  `mobile/src/components/SplitExplain.tsx`), "Your share − paid upfront" card, **Understand the Split Better** table
  (`SplitTableCard`: names fixed, costs scroll sideways, Total, footnote, "X will collect what you're owed"), "Still
  looks wrong?", the net line under "Paid ₹X upfront"; **Waive match fee** with "Waives ₹X (…)", none before an
  Everyone cost; Finalize asks in a card in the middle of a dimmed screen. `CostEditor.tsx`: tab follows the category
  on a new cost, Reduce fee / Waive only on Everyone (older costs keep theirs, notice when leaving drops them), the
  summary line, "Match fee waived · pays this cost", "Pays ₹", the live self-paid line. App label "Ground Fee".
- **Batch 3, players and screens (4p, plus W5's Active/Closed tags): done on `beta` (15 Dec).** "Confirm it's you"
  sends the bot check answer (`useBotCheck` in `ConfirmItsYou.tsx`, `sendConfirmCode(phone, token)`), so admin, UPI ID,
  email and delete keep working once CAPTCHA is on. Player card (`PlayerName`) on squad names and "Who owes what".
  Players see only matches they played (team list and count, Home's next/last card); a ₹0 match is tagged "Waived".
  Match card "1 waived · 1 reduced" (`waiverSummary`); no "Collected so far"; **Match log** card (`MatchLog.tsx`,
  `match_log`, captain/treasurer/admin, 10 then 20 more); Match ID and Team ID at the bottom. Home Activity with waived
  and reduced rows (`my_activity` `p_waivers: true`) and "Your share: ₹X" (`ActivityList.tsx`); "See all" opens the new
  **Activity screen** (`mobile/src/app/activity.tsx`, 30 at a time, Show older; App Link `/activity`). Payments tab
  lists waived/reduced fees (`my_waivers`). Teams list: "Active" or "Closed" instead of "Settled" (W5).
- **Batch 4, offline (4o) and the bottom bar (4z): done on `beta` (15 Dec).** Offline: every request goes through
  `trackedFetch` (`mobile/src/lib/net.ts`, the Supabase client's fetch); each screen loader in `data.ts` is wrapped in
  `offlineSafe`, so a request that never reached CricSplit fails the load (React Query keeps the last data) instead of
  returning empty lists; NetInfo feeds React Query's `onlineManager` (waits offline, refreshes when back); `OfflineBanner`
  ("You're offline. Connect to the internet and pull down to try again.", above the tab bar) and the full-screen "You're
  offline… Try again" in `Loading`. Bottom bar (`TabBar.tsx`): glass (real blur on iPhone via expo-blur; on Android the
  same see-through look without blur, as the website fakes it; solid with Reduce transparency), the pill behind the
  selected tab sliding in 260 ms (none off the tabs; no slide with Reduce motion), slims 68 → 52 while scrolling down
  (`reportScroll` from PavilionScreen; labels fade but stay for screen readers; "+" to 0.8), full again on scrolling up,
  at the top, on a tap or another screen. New packages (SDK 58 versions, both over two weeks old): **expo-blur ~58.0.6**,
  **@react-native-community/netinfo 12.0.1** (native: need this build).
- **4aa–4ad added to 0.5.3 (owner, 17 Dec): done on `beta`.** In Review card: "Paid in cash instead?" / "Paid by UPI
  instead?" with **Approve as cash / UPI** (`confirmPayment(id, method)`); "Took back N payments in the last 30 days"
  (`team_taken_back_counts`, `takenBackText`); Approve or Not received failing with "… took this payment back …" shows it
  and reloads. Record a payment: money In Review counts as paid; **Already In Review** list with **Approve it instead**
  (scrolls up to In Review and swipes to his card); "owes ₹X more (₹Y In Review)". Home: "Pay ₹(owe − In Review) now", or
  a resting "In Review" pill; match screen: resting amber **In Review** card ("₹X sent. Waiting for <collector> to
  approve") from `my_in_review`; the pinned button already matches the cards' width. **Take it back** (`TakeBack.tsx`,
  `take_back_payment`) under his own In Review payment on the Pay screen and Payments tab; "Taken back" chip there and in
  History (neutral, no Undo; `reject_kind` now selected); bell `payment_taken_back` (refresh icon, plain).
- **App version 0.5.3.** Next (owner): build and test (section 10).

## 1. Your payments: which match each payment paid for (W1 item 4)
- Payments tab and the team Pay screen's "Your payments": a line under each payment, text only:
  "For Royal Strikers · 4 Nov", two names, "For 3 matches", "Paid ahead", "Paid back to you".
- Data `rpc my_payment_matches()`; words `paidForLabel` in `shared/payments.ts` (same as the website).

## 2. Announcements on top of Notifications until seen (W2)
- `mobile/src/app/notifications.tsx`: announcements with `seen = false` (from `recent_announcements()`) show first under
  "From CricSplit", tinted like new items; then call `rpc mark_announcements_seen` when the screen opens.
- Up to 10 announcements from the last 90 days; "Now" marks the one showing on Home.

## 3. Text rules on every form (security round, group 1)
- New match: opponent and ground required.
- Every text box: the same length limits and hints as the website, from `shared/text-rules.ts` (`LIMITS`, `HINTS`).
  The database already refuses bad text; this is so players see the rule before they type, not after.

## 4. Account safety (security round, group 2; routes in `docs/MOBILE-API.md`)
- **After login and when the app comes back to the front:** `POST /api/v1/account/session`. Answer `{ ended, check }`:
  - `ended: true` → sign out (another phone logged in, "Log out everywhere else" on another device, or a ban).
  - `check: "dormant"` → an email-code screen before anything else (number unused 6 months): "Email me a code"
    (`POST /api/v1/account/email-code`), code box (`POST /api/v1/account/email-code/check`), same words as the
    website's `/email-check`. Until then the database shows nothing (`me()` is empty).
  - `check: "admin"` → the admin screens ask for the email code first (same calls), after the WhatsApp code.
  - This also makes the app "the one app login" (an older app login ends) and sends the "new login" email.
- **Profile → Your logins:** list from `rpc my_logins` (app or browser, device, when, "this one"), and
  a button to end the other logins (`rpc log_out_everywhere`: ends every OTHER login; the phone stays logged in, so
  no local sign-out), shown only when there is another login and named for it ("Log out the other browser" / "Log out
  your other logins"); then "Done. You're still logged in here." Same words as the website.
- **Log out** in the app stays "this phone only" (it already is).
- **Add player:** show "N of 50 places used, you can add N more" from `rpc add_player_allowance`, and the pause
  message when `paused_until` is set. Phone box: Indian mobiles only.
- **Players list:** "Not on WhatsApp" chip when `team_roster` gives `whatsapp_ok = false` (captain/treasurer only).
- **Login screen:** refuse made-up numbers before sending a code (`isJunkMobile` in `shared/phone.ts`,
  `LOGIN_TEXT.junkNumber`).
- **Delete account screen:** add "This number can't sign up again for 30 days after you delete, and a number can be
  deleted at most twice in 12 months."
- Privacy notice text (26 Nov update) comes in automatically with the build (`shared/legal.ts`).

## 4b. Warnings, holds and bans (security round, group 3a)
The database rules already apply to the app (a held player's changes are refused with the hold message; a banned
account is nobody and its logins are gone). Still to add in the app:
- **Hold strip:** call `my_standing()` when the app opens and comes back; while it returns `held`, a strip at the top:
  "Your account is on hold until <date>. You can still see your teams and pay what you owe. To appeal, email
  hello@cricsplit.com." (same words as `src/components/HoldStrip.tsx`).
- **Banned:** asking for a login code already shows `LOGIN_TEXT.banned` (shared `sendCodeErrorText`). When
  `POST /api/v1/account/session` (or `claim_session`) says `banned: true`, just sign out to the login screen (owner,
  27 Nov 2026: simply logged out, no message).
- **Admin (M7 screens):** a "Needs a captain" chip on teams whose `captain_standing` is set; optional: Warn / Hold /
  Ban / Lift on a player (`admin_warn`, `admin_hold`, `admin_ban`, `admin_lift`, history `admin_player_standing`). The
  emails go out by the daily run (the website sends them at once).
- Privacy notice and Terms (27 Nov update) come in with the build (`shared/legal.ts`).
- The bell fix (no "An email was added" with each new login) and "log out the others" are database changes: already
  live for the app too.

## 4c. Reports and money disputes (security round, group 3b)
The database rules apply already; the app needs the screens (same words from `shared/reports.ts`):
- **Report a problem** on the match screen, under each of "Your payments", and "Report" by each teammate on Players:
  one screen with the reasons (`REPORT_REASONS`), a note (required for "Something else"), `rpc raise_report`; the label
  from `rpc report_target`.
- **Profile → Your reports:** `rpc my_reports` (status chip from `REPORT_STATUS`, CricSplit's note), "Take it back"
  while open (`rpc withdraw_report`).
- **Team payments (captain/treasurer):** the Disputes list from `rpc team_disputes`.
- **Admin:** Needs attention shows "Report"; for now it says to open Admin, Reports on the website (done in the app).
- Bell kinds `dispute_raised` (opens the team's payments) and `report_closed` (opens Your reports).
- Privacy notice and Terms (27 Nov, reports) come in with the build.

## 4d. Real phones (security round, group 4)
- Check the app with large text (Android font size largest), a folding phone's cover screen, no signal mid-save
  (say "You're offline, so this wasn't saved", like the website), and a phone set to Urdu or Arabic (React Native flips
  the layout right-to-left: check the money rows, the tab bar and back arrows still make sense, or force left-to-right).

## 4e. Paying by UPI: reference, QR code, logos, Make Payment, note (27 Nov; SQL `20261127170000_payment_reference.sql`, `20261127200000_open_matches_for_note.sql`)
**Replaced by 4g (28 Nov): no logo tiles and no Make Payment.** Keep only the reference, the note and "How did you pay?" from here.
- Pay screen: get the reference with `rpc my_pay_ref { p_team }` and pass it as `payRef` to the UPI links
  (`shared/upi.ts` puts it at the start of the note; never as `tr`). Show it next to the masked UPI ID ("Reference").
- Receipt and "Your payments": show `pay_ref` (add it to the payments select). Team payments In Review card: "Note CS-…".
- "Paying from another phone? Show QR code" under the app buttons, the same `upiLink(...)` (react-native-qrcode-svg or similar).
- Nothing breaks before this: `claim_payment` didn't change its arguments and stores the reference itself.
- **Select, then Make Payment (27 Nov evening):** four logo tiles, two by two, on Android and iPhone: Google Pay, PhonePe,
  Paytm, CRED (logos in `public/upi-apps/*.svg`; copy them into the app's assets). No BHIM, no "Other UPI app" tile.
  Tapping a tile selects it (green border and tick; also answers "How did you pay?"); the last app used starts selected;
  **Make Payment ₹X** (disabled until an app is picked) opens it. Same on "Pay players back" and "Hand over"
  ("Make Payment ₹X to Rahul"). Copy UPI ID and the QR code stay below. Web: `src/components/UpiApps.tsx`.
- **"How did you pay?":** Google Pay, PhonePe, Paytm, CRED, Other UPI app, Cash (`PAY_OPTIONS`: BHIM gone; old
  payments still say "BHIM" via `PAY_APP_LABEL`). The database still accepts `bhim` so the current app build works.
- **Note:** `payNote({ payRef, team, matches: matchesCovered(open, amount) })` with `open` from
  `rpc my_open_matches { p_team }` (SQL `20261127200000_open_matches_for_note.sql`): "CS-DB559E Sky Hawks v Royal
  Strikers 4 Nov", "CS-DB559E Sky Hawks, 3 matches", or "CS-DB559E CricSplit Sky Hawks". 50 characters at most.

## 4f. Simpler player cards on the team's Players screen (28 Nov; no SQL)
- App screen: `mobile/src/app/team/[id]/squad.tsx` (and `mobile/src/__tests__/squad.test.tsx`). Web: `src/app/teams/[id]/players/page.tsx`
  + `RowMenu.tsx`.
- Profile picture 48 (was 40). Name, then a green **tick** (registered) or grey **clock** (not registered yet) next to it;
  tapping it shows "Registered: Has logged in to CricSplit." / "Not registered yet: Hasn't logged in to CricSplit yet."
  (screen readers hear the words). No "Registered"/"Not registered yet" chips any more.
- Line 2: masked number (captain only) · player types. Line 3: "Form A+, Exceptional" (green) or "New, no history yet".
  Chips only for: Captain / Treasurer / Captain & Treasurer, Not on WhatsApp, holds team money, asked to delete, payments
  not received.
- (Tick/clock replaced by 4i: green circle tick for verified, nothing otherwise.)
- A **⋮** button on every card except your own ("More options for <name>"). Captain sees: Make treasurer (or Remove as
  treasurer), Make captain (registered players only), Report, a line, then **Remove from team** in red with "Remove
  <first name> from the team? Their history and dues stay." Everyone else sees only Report. "Invite on WhatsApp" stays on
  the card. The menu closes by tapping elsewhere and starts closed again after a change saves.

## 4g. Paying by QR (28 Nov 2026; SQL `20261128150000_pay_by_qr.sql`). Replaces 4e's tiles and Make Payment
On the first real match every UPI app (Google Pay, PhonePe, BHIM, CRED) refused CricSplit's pre-filled payment links to a
personal UPI ID ("You've exceeded the bank limit"). A QR code the player scans himself works (owner tested ₹1 in PhonePe,
Google Pay and CRED). The app must never open a UPI app with a pre-filled payment.
- **Pay screen, Hand over and Pay players back:** remove the logo tiles, Make Payment and every `appPayLink`/`upi://` launch.
  Show the QR code at once (`upiLink(...)` drawn with react-native-qrcode-svg or similar, caption "₹X to <first name>" and
  the reference), then **Save QR to gallery** (expo-media-library: save the PNG to Photos), the three steps ("Save the QR
  code. / In Google Pay, PhonePe, Paytm or any UPI app, tap Scan, then the gallery icon, and pick it. / The amount and
  reference fill in by themselves. Pay with your PIN."), and "Or copy the UPI ID". Web: `src/components/PayByQr.tsx`.
- **"How did you pay?":** unchanged choices; nothing is preselected. **UTR is optional** ("UPI reference (UTR), optional";
  a given UTR must still be 12 digits). The database accepts an empty UTR from now on.
- **After finalize_match** in the app: call `POST /api/v1/matches/notify-due { matchId }` so players get their QR on WhatsApp
  (the website does this itself).
- Admin → Messages: label `match_due` "Match finalized, QR code".
- Help text comes from `shared/guide.ts` (already updated).
- Delete `appPayLink`, `UPI_APPS`, `appsFor` and `public/upi-apps/` once the app no longer uses them.

## 4h. Record a payment: Cash or UPI (owner, 29 Nov 2026; no SQL)
- Team payments screen (`mobile/src/app/team/[id]/payments.tsx`): "Record a cash payment" becomes **Record a payment**;
  after the amount, a Cash | UPI switch (Cash first); for UPI an optional line **UPI details (optional)** ("UTR or app,
  e.g. Google Pay 412345678901", 200 characters, text rules) saved as the payment's note (`record_payment` with
  `p_method` 'upi' and `p_note`); shown only while UPI is picked. Button **Record payment**. Web: `RecordHow.tsx`.

## 4i. "Verified" instead of "Registered" (owner, 2 Dec 2026; no SQL)
- Verified = the player has logged in with his WhatsApp code (`verified_at` set / `team_roster.verified`); email not needed.
- Player cards (team squad screen): a **green circle with a white tick** after the name for verified players (tap:
  "Verified: has logged in with his WhatsApp number."; screen readers "Verified"). **Nothing** for players who aren't
  (no "Not registered" chip, no clock); their card keeps "Invite on WhatsApp". Replaces 4f's tick/clock.
- Wording: "N verified, N not yet" (team), "N not verified yet" (squad count), add-player hint "They show as Verified
  once they log in with this number", Admin (M7): "Players verified", "Not verified", "Verified".
- Web: `VerifiedBadge` in `src/app/teams/[id]/players/RowMenu.tsx`.

## 4j. Last seen (section Q, 3 Dec 2026; SQL `20261203100000_last_seen_and_ticks.sql`)
- **On app open and whenever it comes back to the front:** `rpc touch_last_seen()` (no arguments; the database writes
  at most once an hour, so calling it often is fine). Ignore errors.
- **Team squad screen (captain/treasurer only):** `rpc team_last_seen({ p_team })` → `{ player_id, last_seen }[]`; under
  the Form line on each card except your own, small muted text `lastSeenText(last_seen)` from `shared/admin.ts`
  ("Last seen 3 days ago"). The list is empty unless the admin's switch is on (the database decides): show nothing then.
- **Admin (M7):** People: replace "Last active …" with `lastSeenText(p.last_active)` (skip for not-verified players) and
  add the sort pills `PLAYER_SORTS` (pass `sort` to `getAdminPlayers`). Overview: "Active this week" value
  "`active_players_7d` of `players_registered`", sub "verified players seen in 7 days, N new". App switches: a fourth
  switch `last_seen_captains`, "Captains and treasurers can see Last seen" (extend `adminSetSwitch`'s key type;
  `access.lastSeenCaptains` from `creationAccess`). Messages: chips Sent ✓ / Delivered ✓✓ / Read ✓✓ / Failed / Skipped
  from `delivered_at`/`read_at`, the top line from `rpc admin_message_totals({ p_days: 30 })`, and failed reasons in
  plain words (copy `failReason` from `src/lib/whatsapp-webhook.ts` into `shared/` when doing this).
- **Privacy notice:** show `privacyNow(shared)` (from `shared/legal.ts`) with `shared` from `rpc last_seen_shared()`,
  so the line "Your team's captain and treasurer can see when you last opened CricSplit" appears while the switch is on.

## 4k. A treasurer needs a UPI ID (owner, 4 Dec 2026; SQL `20261204100000_treasurer_needs_upi.sql`)
- The database already refuses a treasurer with no UPI ID, and refuses a treasurer removing his: the app just shows the
  error today. Make it as clear as the website (`docs/NEXT-BUILDS.md` R):
- **Squad screen ⋮ (captain):** for a player whose `upi_id` is empty, no "Make treasurer" button: a greyed "Make
  treasurer" with "<First name> hasn't added a UPI ID yet. He needs one to collect money. Ask him to add it in Profile,
  then make him treasurer." and **Remind on WhatsApp** (`upiReminderText` from `shared/share.ts`, his phone; verified
  players only). Not verified: "<First name> hasn't logged in yet. Once he logs in and adds a UPI ID, you can make him
  treasurer."
- **Team screen:** the gold note when the collector has no UPI ID (to him: "Add your UPI ID so players can pay you" →
  Profile; to the captain about his treasurer: name, Remind on WhatsApp, Pick another treasurer). Web: `src/app/teams/[id]/page.tsx`.
- Help text comes from `shared/guide.ts` (already updated).

## 4l. Payment screenshot (owner, 4 Dec 2026; SQL `20261205100000_payment_screenshot.sql`; `docs/NEXT-BUILDS.md` T)
- **Pay screen:** with a UPI app picked, first a big **Add payment screenshot** (expo-image-picker, gallery only, PNG/JPG),
  hint from `PROOF_TEXT.hint` (`shared/proof.ts`). Shrink with expo-image-manipulator (longest side 1600, JPG), SHA-256 of
  the original file (expo-crypto), then `POST /api/v1/payments/screenshot` (multipart `file`, `team`, `hash`) → `{ path }`.
  Preview with Change / Remove (Remove: rpc `discard_payment_proof` then `storage.remove([path])`, and open the UTR box).
  "Can't upload? Enter the UTR instead" opens today's UTR box. Submit disabled while uploading and until there's a
  screenshot or a 12-digit UTR. `claim_payment` gets `p_proof: path`.
- **Your payments (own UPI payment):** "View screenshot" (rpc `payment_proof_paths` → `createSignedUrl(path, 300)` on
  bucket `payment-proofs`), and while In Review "Change screenshot" / "Add screenshot" (upload, then rpc
  `replace_payment_proof(p_payment, p_proof)`; it returns the old file's name: `storage.remove([old])`). At most 3 changes.
- **Team Payments (captain/treasurer):** thumbnail next to Approve / Not received, tap for full screen (pinch to zoom,
  Close); "No screenshot" otherwise; "Screenshot changed" when `proof_changes > 0`. History: "View screenshot" while kept,
  "Screenshot deleted after 30 days" after (`proof_deleted_at`). Add `proof_added_at, proof_changes, proof_deleted_at` to
  the payments query.
- **Report a problem on a payment:** when rpc `payment_has_proof` is true and a money reason is picked, the tick box
  `PROOF_TEXT.shareWithAdmin` → `raise_report(..., p_share_proof: true)`.
- Words: `PROOF_TEXT` in `shared/proof.ts`; Help and Privacy already updated in `shared/`. Mobile tests for each part.

## 4m. Recording with a screenshot, "Check before you record", match link (owner, 5 Dec 2026; SQL `20261205110000_record_payment_screenshot.sql`; `docs/NEXT-BUILDS.md` T2)
- **Team payments → Record a payment and Pay players back (cards and the other-amount form):** with UPI picked, an
  optional screenshot for the chosen player: same upload as 4l with an extra form field `player` (the player's id) to
  `POST /api/v1/payments/screenshot`; picking another player discards it (`discard_payment_proof` + `storage.remove`).
  `record_payment` gets `p_proof`. Cash ignores it.
- **Check box** before every record (a modal): "₹300 from <name>, paid by UPI, screenshot added." + "This is approved
  straight away and comes off what <first name> owes. Are the player, amount and method right?" (pay back: "… paid back
  to <name> by UPI …" + "It's saved straight away. …"); gold warning when that player has the same amount In Review;
  Go back / Yes, record it (stays up showing Saving… until saved). Web: `recordCheck` in `RecordForms.tsx`.
- **Your payments:** "View screenshot" also on recorded payments with a screenshot (no Change).
- **For which match? (T3, SQL `20261205120000_team_open_dues.sql`):** on Record a payment, `rpc team_open_dues({ p_team })`
  → per player and match what's left (`left_paise`, `review_paise`, `ord` = oldest first). A match picker ("Any match
  (clears the oldest first)" + matches still owed, newest first, "vs X, 4 Dec · ₹40 left (3 players)"); it narrows the
  players and fills in what's left. The check box adds "Counts for: …" and the older-match warning (`whereItGoes`,
  `matchLabel` in the web's `RecordForms.tsx`; move them to `shared/` when doing this).
- **Match screen:** `rpc match_proofs({ p_match })` → `{ player_id, payment_id }[]`; signed links as 4l; "View screenshot"
  under that player's line.

## 4n. Waiver reasons (owner, 6 Dec 2026; SQL `20261206100000_waiver_reasons.sql`; START-HERE "Agreed next" 1). Done in code, waits for 0.5.3
- **Done in the app code** (same as the website): Waive / Reduce fee on a cost (`CostEditor`) and Waive on the match
  screen need a reason: quick picks as chips (`components/ReasonPicker.tsx`, picks and rules in `shared/waiver-reasons.ts`)
  or "Something else…" to type one. Undo waiver opens the same picker with its own picks, reason optional.
- **Match screen lines** come from `shared/match-view.ts` (`whoOwes().notes`): "Waived: Birthday", "Waived (Ground): Injured",
  "Reduced from ₹510 (Balls): …", "Waiver removed: …". Data: `match_participants` now also selects `unwaive_reason, unwaived_at`.
- **Old app builds (0.5.2):** waiving without a reason is refused by the database with "Pick or type a reason"; typing one works.
- **Check on the phone (0.5.3):** waive with a pick, with a typed reason, try "na"; undo with and without a reason; edit a
  cost with Reduce fee; the lines show for the captain and for a player on his own line.

## 4o. Offline: say so instead of showing empty screens (owner, 7 Dec 2026). For 0.5.3, waiting for GO
- **Seen:** app in the background, internet off, opened it and pulled down to refresh: the screens showed with no data
  and no message.
- **Why:** the loaders in `mobile/src/lib/data.ts` turn a failed request into empty lists (`data ?? []`), so a refresh
  with no internet "succeeds" with nothing in it; React Query also doesn't know the phone is offline.
- **Plan:** loaders throw when a request fails (a network failure becomes "You're offline"); keep the last data on
  screen when there is some, with a banner "You're offline. Connect to the internet and pull down to try again";
  a full-screen message with Try again when there's nothing to show; tell React Query about the connection
  (`@react-native-community/netinfo` + `onlineManager`) so it refreshes by itself when the internet is back.
  Unit tests for each loader's failure and the banner. The website already shows the browser's own offline page.
- Also in 0.5.3 from `docs/NEXT-BUILDS.md` W3: player card on tap in the squad, Confirm it's you bot check, and the
  match and waiver fixes.

## 4p. W3 + W4 for the app (owner, 7–9 Dec 2026; website done, `docs/NEXT-BUILDS.md` W3/W4). For 0.5.3, plan when building **Done on `beta` 15 Dec 2026 (batch 3), ships with 0.5.3.**
- Already shared (the app shows them as soon as it's built): "Ground Fee", the waiver lines with amounts, the
  "1 waived · 1 reduced" line data (`matchView().waiverSummary`), full paid dates.
- To do in the app: players' match list only matches they played (+ Home card), "Waived" tag, no Waive before a cost,
  Activity with waivers (`my_activity` with `p_waivers: true`) and "your share ₹X", an Activity screen (`p_before`),
  Payments waivers (`my_waivers`), player card on tap (`player_card`, bottom sheet), Confirm it's you bot check,
  match log (`match_log`) for captain/treasurer/admin, two-line cost card, no "Collected so far", short IDs.

## 4q. Add cost fixes (owner, 10 Dec 2026; website done, `docs/NEXT-BUILDS.md` W6). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 2), ships with 0.5.3.**
- Already shared: the new rounding (`shared/money/split.ts`, so the preview matches what's saved once built) and the
  ⓘ next to "Split between" (`TIPS.split`, already in `CostEditor.tsx`). Until 0.5.3, 0.5.2's Add cost preview can show the old rounding; the saved
  amounts are the new ones.
- To do in `CostEditor.tsx`, same as the website's `ExpenseEditor.tsx`: share dropdown only on Everyone (older costs
  keep theirs), "charged" for match-waived players ticked on Some players, summary line instead of the tab hints,
  tab follows the category on a new cost, notice when leaving Everyone drops reductions.

## 4r. "Waive match fee" and "How the split works" (owner, 10 Dec 2026; website done, `docs/NEXT-BUILDS.md` W7). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 2), ships with 0.5.3.**
- The database rule (match waiver = Everyone costs only) already applies to the app; `CostEditor.tsx`'s preview
  already follows it.
- Match screen: "Waive" → **Waive match fee** with the "Waives ₹X (…)" line (same as `waiveEffect` in the website's
  match page), no button until there's an Everyone cost; update `match.test.tsx`.
- Match screen, finalized: **How the split works** from `explainCosts` and `mySum` (`shared/split-explain.ts`): each
  cost opens (sentences + people with notes and amounts), the "Your share − paid upfront" line, "Still looks wrong?
  Ask <captain>, or report a problem" (Report screen with `?match=`).
- Finalize: confirm in a card in the middle of a dimmed screen that can't scroll ("Finalize this match?", the same line as the website's
  `ConfirmSubmit` with `sheet`, Cancel | Finalize, "Finalizing…"), not an inline question.

## 4s. Paid-upfront sum; no self-paid One player cost (owner, 10 Dec 2026; website done, `docs/NEXT-BUILDS.md` W8). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 2), ships with 0.5.3.**
- Match screen, Who owes what: show `netText` from `whoOwes` under the "Paid ₹X upfront" line.
- Match screen: one **Match costs** list; on a finalized match each cost opens to show its split (as the website).
  `splitLabel` and "How we got" now give "Shared among All" / "Shared among 3 of 5" (shared, so the app shows it once built).
- `CostEditor.tsx` already refuses a One player cost paid by that player (the database does too); show it live as the
  website does (`self-paid` line under the summary).

## 4t. "Who pays you back" (owner, 10 Dec 2026; website done, `docs/NEXT-BUILDS.md` W9). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 1), ships with 0.5.3.**
- Already in the app: the bell item `owed_back` (cash icon, opens the team; `notifications.tsx`), the Help FAQ text and
  the match page's "Amandeep will pay you back" once `whoOwes` gets `collector` (pass it as the website does).
- To do: the note under "Team owes you" on the team screen (with a link to Help → that answer), and the Home line with
  the collector's name per team (names from `team_roster`).

## 4u. "Understand the Split Better" (owner, 11 Dec 2026; website done, `docs/NEXT-BUILDS.md` W10). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 2), ships with 0.5.3.**
- Match screen, finalized: the collapsible table from `splitTable` (`shared/split-explain.ts`): names fixed on the left,
  sideways scroll, your row highlighted, reduced/waived marks, Total row, the same footnote. The Help FAQ picture is
  already shown by the app's Help once built.

## 4v. Payment messages, UPI pay-back screenshot, advance switch (owner, 11 Dec 2026; SQL `20261211100000_advance_switch_and_payback_screenshot.sql`; website done). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 1), ships with 0.5.3.**
- **Record a payment / pay back:** call `POST /api/v1/payments/record` (`recordPayment` in `mobile/src/lib/actions.ts`)
  instead of the direct `record_payment`, so the player gets the WhatsApp message (payment recorded / paid back in cash
  / paid back by UPI with the screenshot). Until then the app's recordings send no WhatsApp (the bell still works).
- **UPI pay-back needs the screenshot:** the database refuses a UPI pay-back without it ("Add the screenshot of the UPI
  payment you sent"). Make the screenshot box required for UPI on the app's pay-back card and "Paid a different amount"
  form, with the website's hint: "Needed to mark it paid by UPI. It will also be sent to <first name> on WhatsApp."
  Until then the app's UPI pay-back shows that error; cash works.
- **Advance switch:** Admin → App switches gets "Players can pay in advance" (`advance_open`, `adminSetSwitch`; the
  hint texts as on the website, `src/app/admin/AppSwitches.tsx`). The database already enforces it, so the app shows
  the refusal ("Rahul owes ₹300. Advance payments are switched off, so record ₹300 or less") with no build.

## 4w. Pay back waits for the money (owner, 11 Dec 2026; website done, `docs/NEXT-BUILDS.md` W12). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 1), ships with 0.5.3.**
- Team screen Dues and the pay-back cards: the Pay back button is live only once the collector holds enough team money
  to cover that player (`payBackReady` in `shared/payback.ts`; holding = the collector's positive net). Until then:
  greyed out, "Team money in hand: ₹11 of the ₹25 needed. Pay back once the others pay." (`payBackWaitText`), and a
  "Pay from my own pocket" link that asks first (`ownPocketQuestion`), then shows the usual card. A former treasurer's
  cards compare with what he holds.

## 4x. Dues by match and pay-back per match (owner, 11 Dec 2026; website done, `docs/NEXT-BUILDS.md` W14). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 1), ships with 0.5.3.**
- Team screen Dues: match chips when two or more matches are being collected; one match's rows from `team_open_dues` +
  `team_owed_back_by_match` (`shared/dues-by-match.ts`: `collectingMatches`, `matchDueRows`, `owesLine`), and the
  "₹X of ₹Y collected" line from `team_match_progress`.
- Pay-back cards: "For vs Lions, 4 Dec" (`owedParts`, `owedForText`), also in the check box.
- The WhatsApp to the player owed is sent by the server when the app calls `/api/v1/matches/notify-due` (already does).

## 4y. Payments History and Reverse (owner, 11 Dec 2026; website done, `docs/NEXT-BUILDS.md` W16). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 1), ships with 0.5.3.**
- Show Reverse in the app's team History only for the admin or while `reverse_open` is on (`creationAccess().reverseOpen`);
  the database already refuses it otherwise (the app shows the error until then). Admin → App switches gets "Captains
  can reverse payments". Keep Undo for anything already reversed.
- History: 10 at a time with "Show 10 more", and the match line per payment (`team_payment_matches`, `forMatchesText` in
  `shared/dues-by-match.ts`). Home's next match: same-day matches newest-made first.

## 4z. Bell count and Record a payment list (owner, 13 Dec 2026; website done, `docs/NEXT-BUILDS.md` W18). For 0.5.3 **Done on `beta` 15 Dec 2026 (batch 1) except the bottom bar (batch 4).**
- Bell: add 1 for an announcement only when `my_bell_status().unseen_announcement` is true (database, same rule as
  the list). Stop using the phone note `cs-bell-seen` (`mobile/src/lib/seen.ts`): after a fresh login it went missing and
  the bell showed one more than the list.
- Record a payment: with `advance_open` off, list only players who owe (`net_paise > 0`); with nobody owing, show
  "Nobody owes the team anything right now. You can record a payment once a match is finalized and someone owes."
  instead of the form. With it on, the whole squad as now.
- History (and In Review): tap a name for the player card (`player_card`); former players stay plain text.
  Built as `PlayerName` in `mobile/src/components/PlayerCard.tsx` (a card over the screen; the Profile shares its
  `FormCardBody`). 4p can reuse it for the squad and match names.
- Bottom bar: glass look (expo-blur) with a bright pill behind the selected tab that slides on tap, like the website (W19);
  slims to icons only while scrolling down, back on scrolling up (W20).

## 4aa. Approve another way; "Approve it instead" (owner, 15 Dec 2026; SQL `20261215120000_approve_with_method.sql`; website Live 16 Dec). For the next app build (after 0.5.3) **Done on `beta` 17 Dec 2026, in 0.5.3.**
- In Review card (team Payments): under Approve / Not received, a "Paid in cash instead?" (UPI claim) or "Paid by UPI
  instead?" (cash claim) section: "<First name> said <method>. If you got the money <other way>, approve it that way so
  the history is right. The amount and payment time stay the same." and an **Approve as cash** / **Approve as UPI**
  button. It calls `POST /api/v1/payments/confirm { paymentId, method: "cash" | "upi" }` (the route already takes the
  optional `method`; without it, approving is unchanged). The database clears the app and UTR when approving as cash
  and uses "Other UPI app" when approving as UPI.
- Record a payment: money In Review counts as paid. A player whose whole due is In Review isn't in "Who paid?" (with
  `advance_open` off); he's listed above the form under "Already In Review": "₹300 In Review. Paid you another way? You
  can approve it as that." with **Approve it instead**, which scrolls to his In Review card. Part In Review: his row reads
  "owes ₹200 more (₹100 In Review)". With nobody left to record but someone In Review, show only that list (no
  "Nobody owes" note). Website: `src/app/teams/[id]/payments/page.tsx` (`inReviewBy`, `leftToPay`, `waitingReview`).
- Until then the app approves as the player picked, and recording money that's already In Review is refused by the
  database with "… Approve that payment instead", as now.

## 4ab. Pay buttons rest as "In Review"; bottom button width (owner, 16 Dec 2026; no SQL; website Live 16 Dec). For the next app build **Done on `beta` 17 Dec 2026, in 0.5.3.**
- Home dark card: the button asks for `owe − myInReview` ("Pay ₹200 now"); when that's ₹0 (everything owed is In
  Review), show a resting, non-tappable "🕒 In Review" pill instead (website: `data-testid="home-in-review"`).
- Match screen (player): when `my_in_review` (from `team_match_progress`) is true, the pinned Pay button becomes a
  resting (not tappable) card-width pill: amber (`bail`) 1.5px edge on `gold-soft`, a filled amber circle with a white
  clock, then "In Review" (bold) over "₹X sent. Waiting for <collector's first name> to approve" (owner, 16 Dec: the
  plain gold one looked bland in light mode); otherwise "Pay ₹X" as now.
- The pinned bottom button is as wide as the screen's cards (website `BottomAction`: max 30rem, 29rem from 640px).

## 4ac. "Take it back" (owner, 16 Dec 2026; SQL `20261216100000_take_back_payment.sql`; website Live 16 Dec). For the next app build **Done on `beta` 17 Dec 2026, in 0.5.3.**
- Your payments (Pay screen and Payments tab): under the player's own payment while In Review (`claimed_by_player`,
  direction in), a red text button **Take it back** that asks first ("Take back this ₹300 payment? It leaves In Review
  and your captain is told. If you've paid, send it again with the right details.") and calls the database directly:
  `take_back_payment(p_payment)`. Refresh the screen after.
- Status chip: `paymentStatus` in `shared/payments.ts` now returns **Taken back** (neutral) for `reject_kind =
  'withdrawn'`; select `reject_kind` (now readable) with the payments. Team Payments → History: "Taken back", no Undo
  (`undoable` already says no).
- Bell: new kind `payment_taken_back` (to the collector): refresh icon, plain tone.
- Help already has the new question "I sent a payment with a mistake. Can I change it?" (`shared/guide.ts`, id
  `take-back`); until this build the app's Help mentions a button the app doesn't have yet.

## 4ad. Take it back: limit, count, "he took it back" (owner, 16 Dec 2026; SQL `20261216120000_take_back_limit.sql`; website Live 16 Dec). For the next app build **Done on `beta` 17 Dec 2026, in 0.5.3.**
- The limit and the new messages are in the database, so the app already shows them as errors (no build needed for that).
- Team Payments, In Review card: under "N earlier payments not received", a muted line `takenBackText(n)` (`shared/payments.ts`)
  from `team_taken_back_counts(p_team)` (direct call; captain/treasurer/admin).
- When Approve or Not received fails with "... took this payment back ...", show it and reload the list so the card goes.

## 5. Small checks
- Login code expiry wording: now 5 minutes in the app, on the website and in the Feature Guide (owner, 3 Dec). Owner: check
  Supabase (Authentication → phone OTP expiry) is 300 seconds or less on `cricsplit-beta` and `cricsplit`.
- Dependabot: the app's warnings are build/test tools only (glob, minimatch); update only when Expo/Jest do.

## 6. After the build (owner)
- On the PC: `git pull`, `cd mobile`, `npm ci`, `npx eas-cli@latest build --profile preview --platform android`.
- Test on the phone, including the bot check. Then switch CAPTCHA protection on in Supabase `cricsplit-beta`
  (secret key) and log in once on the website and the app (see "Bot check switch-on" in CricSplit-START-HERE).

## 7. Fixes after the 0.5.0 phone test (owner, 4 Dec 2026) → app 0.5.1
- **Report bounced to Home**: the Report screen wasn't on the signed-in list (now `SIGNED_IN` in `mobile/src/lib/gate.ts`;
  a test checks every signed-in screen is on it). Affected the squad ⋮ menu, payments and the match screen.
- **Bot check twice**: it now shows on the number screen only; the code screen has none (typing the code needs no
  check). "Resend code" fetches a fresh answer and shows the box only if Cloudflare wants a tick. Website the same.
- **Slow saves**: results show as soon as the save succeeds and the rest of the app refreshes behind it
  (`refreshTeam(id, wait)`); Pay, team Payments, the squad and the team screen load in one round instead of two or
  three; every button gives a light vibration and a clearer pressed look. Beta timings before: team Payments
  1.1–1.8 s, match 0.8 s (Admin → Speed); compare after 0.5.1.
- **WhatsApp links**: Android App Links for the screens the app has (needs `public/.well-known/assetlinks.json` live
  before installing 0.5.1; see MOBILE-APP.md). The website hands a page opened inside WhatsApp to the phone's
  browser (Android) or shows how to open it in Safari (iPhone). iPhone App Links come with the iOS release.
- **Expo packages** brought to SDK 58.1.1's versions (the 8 the build's expo doctor warned about: expo, metro-runtime,
  Sentry, dev-client, file-system, router, sharing, splash-screen, plus jest-expo). React Native unchanged (0.88.1).

## 8. Found in the 0.5.1 phone test (owner, 4 Dec 2026 evening)
- 0.5.1 tested: login check once, Report, quick saves, ₹1 QR payment all working. Not yet checked: largest font,
  Urdu/Arabic, aeroplane mode.
- **Recorded payment showed "12 pm"** (recorded at 8 pm): Record a payment asks for a date only, and every recorded payment
  was saved at midday. Now a payment recorded for today keeps its real time; an earlier day stays at exactly 12:00:00 India
  time and shows as the date alone (`recordedAt`, `paidWhen` in `shared/payments.ts`; website and app). App part in 0.5.2.
- **WhatsApp links still opened inside WhatsApp**: App Links are verified on the phone (Settings → Open by default:
  beta.cricsplit.com, 1 verified link), but WhatsApp opens links in its own browser and never asks Android; that browser
  doesn't name itself, so the website's hand-off didn't fire (no strip). The website now treats any Android app's built-in
  browser ("; wv)" in the user agent) as inside an app and hands the page on (`shared/in-app.ts`). Website only.
- **0.5.2** = the app part of the time fix + 4k (treasurer needs a UPI ID) + 4l (payment screenshot) + 4m (recording with a screenshot, check box, For which match?, match link).

## 9. Testing 0.5.2 on the phone (owner)
- Build: on the PC `git pull`, `cd mobile`, `npm ci`, `npx eas-cli@latest build --profile preview --platform android`.
- **Real money (paying changed):** a ₹1 UPI payment with a screenshot from the gallery in Google Pay, PhonePe and CRED;
  then one with the UTR only; approve them on team Payments (thumbnail, full screen, pinch to zoom).
- Your payments: View screenshot; Change screenshot while In Review.
- Record a payment: For which match?, UPI with a screenshot, the check box (and Go back); Pay players back with a
  screenshot; View screenshot on the match screen.
- Squad ⋮ on a player with no UPI ID: greyed Make treasurer, Remind on WhatsApp; the team-screen note.
- Report a problem on a payment with a screenshot: the share tick box.
- Recording a payment for today shows the real time (not 12 pm).
- Still open from before: largest font size, Urdu or Arabic, aeroplane mode then a save.

## 10. Testing 0.5.3 on the phone (owner)
- Build: on the PC `git pull`, `cd mobile`, `npm ci` (two new packages), `npx eas-cli@latest build --profile preview --platform android`.
- **Real money (paying changed: recording now goes through the server):** a ₹1 UPI payment by QR with a screenshot in
  Google Pay, PhonePe and CRED (Paytm if at hand); approve it. Record a payment (cash) and check the player's WhatsApp.
  Pay a player back by UPI: the screenshot is required and reaches him on WhatsApp.
- Pay back: greyed until the team money in hand covers it; "Pay from my own pocket". Dues: match chips with two matches.
- Team owes you: the note on the team screen and the Home line; History: match line, Show 10 more, no Reverse (switch off).
- Match: tap a cost (How the split works), Understand the Split Better (swipe sideways), Waive match fee line, Finalize card,
  Match log (captain), Match ID / Team ID, tap a name for the player card (also in the squad, History, In Review).
- Add cost: tab follows the category; summary line; One player paid by himself shows the warning.
- Home → Activity → See all → Show older; Payments tab shows waived fees.
- Admin → App switches: "Players can pay in advance", "Captains can reverse payments". Confirm it's you (UPI ID change)
  asks the bot check and sends the code.
- **Aeroplane mode:** open a screen you've seen, pull down: last data stays with "You're offline…" at the bottom;
  a screen never opened says "You're offline… Try again"; turn the internet back on: it refreshes by itself; a save says
  "You're offline, so this wasn't saved".
- Bottom bar: glass look, the pill slides between tabs, the bar slims scrolling down and comes back scrolling up.
- **4aa–4ad:** pay ₹1 by UPI, then as captain: "Paid in cash instead?" → Approve as cash (History shows Cash). Send
  another, and in Record a payment see him under "Already In Review" → Approve it instead jumps to his card. While a
  payment is In Review: Home shows "In Review" instead of Pay, and the match screen shows the amber In Review card.
  Take it back from Your payments (asks first; "Taken back" chip; captain's bell and History say so). Approve a card the
  player has just taken back on another phone: the message, and the card goes.
- Still open: largest font size, Urdu or Arabic.

## 11. Found in the 0.5.3 phone test (owner, 17 Dec 2026) → app 0.5.4
- **Android tab bar wasn't glass:** just see-through, with a white box showing behind it while scrolling. The website's is
  right. Why: Android can only blur a view marked as a blur target, so 0.5.3 used a plain see-through fill there; and its
  shadow (elevation) showed through the see-through bar as the box.
- **Fix (`TabBar.tsx`, `lib/glass.ts`, `PavilionScreen`):** each screen's content is a `BlurTargetView` (expo-blur) and
  tells the bar when it comes into view; the bar's `BlurView` blurs it (`dimezisBlurViewSdk31Plus`: Android 12 and newer;
  older phones get a stronger tint, no blur), then the website's tint (light `rgb(232 238 245 / 0.34)`, dark
  `rgb(20 26 36 / 0.42)`), the top highlight and the bright edge, clipped to the round ends; the pill near-white as on the
  website. No Android shadow (iPhone keeps its soft one). While a screen is still loading, the bar shows the tint alone.
- **Player card half see-through (owner's screenshot, 17 Dec):** sometimes the dark card that opens on tapping a name
  was dark only at the top; its grade, numbers and Close showed straight over the squad. The card opens on "Loading…"
  and grows; Android sometimes kept the gradient (a "100%" SVG) at the first, smaller size, and the card had no colour of
  its own. **Fix (`ObsCard`, every dark card):** a solid dark colour under the gradient, and the gradient drawn at the
  card's measured size, redrawn when it changes. Test `obscard.test.tsx`.
- **Screen behind a pop-up not dimmed (owner, 17 Dec):** the player card, "Check before you record" and "Finalize
  this match?" are meant to darken the screen behind them; on the owner's Android phone they didn't. The dim was painted
  on the same layer that catches the tap outside. **Fix (`ModalBackdrop`, pavilion.tsx):** the dim is its own layer
  under the pop-up, the tap catcher sits separately. The ⓘ tips and the ⋮ menu stay undimmed on purpose. Test in
  `squad.test.tsx` (dim shown; tapping the card keeps it, outside closes it).
- **Check on the phone (0.5.4):** tap names in the squad, a match, History and In Review several times: the card is
  dark top to bottom every time, and the screen behind it is clearly darker; same behind "Check before you record" and
  "Finalize this match?". Tapping outside the card closes it; tapping the card doesn't. Scroll Home, a team, a match and Payments: words and cards behind the bar look frosted,
  no white box; light and dark mode; switching tabs; scrolling stays smooth (tell me if it stutters: the blur can be
  made lighter).

## 12. Look-and-feel round (owner, 17 Dec 2026) → app 0.5.5

The owner's phone check of 0.5.3 (with screenshots) plus a screen-by-screen comparison with the website. Built on `beta`;
item 15 (captain's setup checklist) left out by the owner.

- **Team Payments:** "Nobody owes the team…" box gets its padding; "Show 10 more" is a full-width soft grey button with
  a gap under History (website `ShowMore`).
- **Light/Dark/Auto:** the pill moves the moment it's tapped (press feedback too); the colours follow a frame later.
- **Match header:** the status sits exactly under "vs" for every status (the chip no longer sits left; the ⓘ goes to its
  side); team columns share the space like the website, so long statuses fit.
- **Match page:** one 16 gap between the cards under "Who owes what" (lock card, Match PDF, match log).
- **New match:** "+" works out the team first; with one team it opens that team's New match directly, form preloaded,
  one slide (before: two slide-ups and two loading screens).
- **Dark card shadow:** it was set but never drawn on Android (a shadow needs the view's own background).
- **Headers:** Log in and Report a problem: the card lifts over the sky with a soft shadow. Your logins / Your reports:
  big header ("Your account"). Activity: the small bar. The small bar (Help, Delete account, Privacy/Terms,
  Notifications, Activity) stays pinned and frosted while the page scrolls under it.
- **Bell** on New match (which team?), Start a team, Report a problem and Activity.
- **Team page:** "Matches you play in will show up here." (website words); Dues rows: Collect / Pay back beside the
  amount; swipe a player left for a green Remind (WhatsApp), with the website's tip line.
- **Welcome slides:** the website's three for a player who joined in the last 14 days, once on this phone (Skip / Next /
  Got it; pictures from cricsplit.com/guide).
- **Check on the phone (0.5.5):** each item above; the "+" with one team and with two; swipe on Dues (and normal
  scrolling over it still works); toggle light/dark several times; the pinned bar on Help while jumping to FAQs;
  a new test player sees the slides once.

## 13. App 0.5.6: package updates, owner's fixes, smoothness (owner, 17 Dec 2026)

- **Package updates** (from `expo doctor` on the 0.5.5 build): expo 58.1.4, expo-router 58.1.1, react-native 0.88.2,
  react-native-screens 4.31.0, expo-blur 58.0.7 and 7 patch updates. **Run `npm ci` in `mobile/` before building.**
- **Squad card (team page):** "12 players" and "View & manage ›" on one line, faces on their own line below (as many
  as fit, then "+N"); nothing overlaps; the whole card opens the squad.
- **"N payments not received" (squad, website and app):** shown only while the player still owes the team (option B).
- **Bottom bar:** a clear gap between the selected pill and the "+"; a stronger pale tint in light mode, so it can't look
  grey/dark (owner's Home screenshot).
- **Smoothness round:**
  - The selected pill slides on the phone's graphics side.
  - Counting-up amounts redraw only themselves, not the whole screen while it slides in.
  - The pinned top bar uses a plain frosted tint on Android, so there's one blur, not two.
  - Scroll updates are halved.
  - New **Profile → Appearance → Reduce effects** switch: no blur at all, for phones that still feel slow.
  - Not done (no need yet): drawing long lists only as needed. The long ones are paged or capped (History 10 at a
    time, Activity paged).
- **Check on the phone (0.5.6):**
  - The squad card with 12 players.
  - Ammy no longer shows "1 payment not received".
  - The bar on Home in light mode.
  - The gap either side of "+".
  - Scrolling Home, a team, a match and Payments; opening a team and a match (does the number count up smoothly?);
    switching tabs.
  - "Reduce effects" on and off.
  - After the package updates: back gestures, the bottom bar's glass, pop-ups, QR save, photo picker.

- **Waiting for the owner's 0.5.6 phone test (17 Dec):** redo Dependabot PR #7 (vite 7.3.7 → 8.4.4, a security
  update; used only by the website's test runner and an unused Sentry part) on `beta`: newest fixed version, make the
  unit tests pass, all checks, then close #7. Don't merge #7 on GitHub.

## 14. Leftover rupees shared out (owner, 18 Dec 2026) → next app build

- Already in the code (shared with the website, `docs/NEXT-BUILDS.md` W25): the new split in the Add cost preview, the
  player order (`byPlayerOrder` in `CostEditor.tsx`), "How the split works", Help and the ⓘ words.
- Until a build has it, the app's Add cost preview can show the old rounding (all extra on the captain); the saved amounts
  are right, because the database works them out.
- **Check on the phone:** ₹1,000 among 7 shows six players ₹143 (captain included) and the last one ₹142, before and
  after saving.

## 14. App 0.5.7: the split dock (owner, 18 Dec 2026)

The owner wasn't happy with the light-mode glass bar ("not WOW"; "Payments" touched the pill). Chosen from mock-ups:
**split dock**, **hide while scrolling**, **app only** (the website keeps its bar).

- **Look:** a dark "ink" four-tab bar (Home, Teams, Payments, Profile), a lifted dark grey in dark mode, with the round
  green "+" (New match) as its own button beside it; players without "+" get the full-width bar. Solid, so Android draws
  a real shadow and **no blur at all**: the blur plumbing on every screen (`lib/glass.ts`) is gone, and so is 0.5.6's
  "Reduce effects" switch (`lib/effects.ts`), which had nothing left to turn off.
- **Pill:** white, one width that fits the longest label ("Payments") plus room, centred on the selected tab; springs
  there on the graphics side; the selected icon pops; a light tick on every tab and "+" tap.
- **Hide on scroll** (replaces slimming): down 10 px → the bar and "+" slide away; up 10 px, the top, the very bottom of
  the page, a tap on the bar or another screen → back. The pinned green buttons (Share dues, Pay, Finalize, Create
  match) slide down with it. "Reduce motion" on the phone: the bar always stays.
- **Check on the phone (0.5.7):** light and dark mode; captain (with "+") and a player (without); tap through all four
  tabs (pill spring, icon pop, tick); scroll down and up on Home, a team, a match, Payments; reach the bottom of a long
  page; a match's "Share dues" button following the bar; "+" still opens New match in one step.

When this round ships: tick it off here, update the Feature Guide and CricSplit-START-HERE.

## 15. Repeat last match (owner, 19 Dec 2026) → next app build

Website W26 (`docs/NEXT-BUILDS.md`). In the app: "Repeat last match" on the team screen and New match; fill in players, ground
and the costs Everyone shared (amounts to change or untick, "Who paid for these?"); save with `create_match_with_costs`
(direct). Then drop "On the website," from Help's "Create a match" (`shared/guide.ts`). Until then New match works as before.

## 16. Team join link (owner, 19 Dec 2026) → next app build

Website W27 (`docs/NEXT-BUILDS.md`). `/join/<code>` links open in the browser (not in the app's link list), so players can use them
now. In the app, all direct database calls:
- **Squad (captain):** the "Wants to join" list (`team_join_requests_list`, `answer_join_request`; false = already answered) and
  the Team join link card (`team_join_link`, `share_join_link`, `stop_join_link`; text `joinLinkText` in `shared/share.ts`).
- **Home:** "Waiting for the captain to let you in" (`my_join_requests`). **Team:** the count on Add player.
- **Notifications:** an icon for `join_request` (opens Squad). Until then that bell opens Squad with nothing to approve: the
  captain approves on the website.
- Later: open `/join/<code>` inside the app (a screen, plus `APP_LINK_PATHS`). Then drop "on the website," from Help
  (`shared/guide.ts`).

## 17. Who's playing (owner, 19 Dec 2026) → a later app build

Website W28 part 1 (`docs/NEXT-BUILDS.md`). Hidden unless `availability_open` is on (`creationAccess().availabilityOpen`). Until this
is built, the bell and the shared link open the website (`/playing/<id>` isn't in the app's link list). All direct calls:
- **Home and Team:** the open questions with his own answer (`my_availability`); the captain's "Ask who's playing".
- **The question:** `availability_question`, `answer_availability`, `change_availability`, `cancel_availability`; words and sums in
  `shared/availability.ts`, the WhatsApp text `availabilityText` in `shared/share.ts`.
- **New match** from a question: `create_match_from_question`, In players ticked.
- **Notifications:** icons for `availability_asked` and `availability_cancelled`. **Admin → Overview:** the switch "Captains can ask
  who's playing" (`mobile/src/components/admin/Overview.tsx`, `AppSwitchKey`); until then switch it on the website.
- **Team page:** the website's New match shortcut opens a menu (New match, Repeat last match, Ask who's playing) instead of cards
  on the page (20 Dec); do the same here, for section 15's Repeat last match too. Home's New match and the + open it as well: choose, then pick the team
  (skipped with one team, whose name is in the menu).

## 18. Launch rules (owner, 20 Dec 2026) → next app build

Website W29 (`docs/NEXT-BUILDS.md`). The database already enforces all of it; until this is built the app shows the refusal as an error.
- **New team:** `getCreationAccess` in `mobile/src/lib/data.ts` also calls `one_team_stops_me` and passes it to `creationAccess()` (4th
  value); `team/new.tsx` shows "You already run a team" (words in the website's `PausedNotice.tsx`).
- **Write-off form** (`squad.tsx`): while `creationAccess().giveUpOpen` is false, no Forgive / Give up choice: send `forgive`, with the
  website's line.
- **Admin → Overview:** the switches "One team per captain or treasurer" and "Captains can give up on dues". The squad limit already comes
  from the database.

## 19. Team requests (owner, 20 Dec 2026) → next app build

Website W30 (`docs/NEXT-BUILDS.md`). Until this is built the app says "New teams are paused"; the answer's WhatsApp button and bell open the
website, where it all works (`/teams/new` isn't one of the app's links).
- **Start a team:** `loadAccess` in `mobile/src/lib/data.ts` also calls `team_start_approved` and passes it to `creationAccess()` (5th value;
  the 4th is section 18's). Show the Start a team button when `canCreateTeam` or `canAskForTeam`.
- **`team/new.tsx`:** `my_team_start()` says where he stands; the form calls `ask_to_start_team` (direct). Words and choices in
  `shared/team-requests.ts`; screens as in the website's `RequestTeam.tsx`. Approved: the normal form with `team_name` filled in.
- **The limit:** show `playersLimitText(default_team_max())` under the number of players; never write 30 in the app. Changing it
  (`admin_set_default_team_max`) can stay on the website.
- **Admin:** answering needs our server (WhatsApp and email), so either a route `POST /api/v1/admin/team-requests` or keep it on the website
  and link there. Needs attention: give `KIND` in `Overview.tsx` a fallback for kinds it doesn't know (today it would crash).
- **Bell:** icons for `team_request`, `team_request_approved`, `team_request_waitlisted`, `team_request_declined`.

## 20. Teams with the same name (owner, 20 Dec 2026) → next app build

Website W31 (`docs/NEXT-BUILDS.md`). Until this is built the app shows only the name, as before.
- **The line:** `teamsSharingAName` and `sameNameLabels` in `shared/teams.ts`. Captain's name from `team_roster`, asked only when two names
  match (the website's `getSameNameLabels`). Add `short_id` to `TEAM_COLS` in `mobile/src/lib/data.ts`.
- **Where:** Teams tab, Payments tab (Pay buttons with the logo, teams you collect for, your payments, waivers), the Pay screen (top and
  receipt), Home (what you owe, My teams) and the New match team list.

## 21. Package security warnings (owner, 23 Dec 2026) → in the code (29 Dec), next app build

Done in `mobile/package.json` (`overrides`); `npm audit` in `mobile/` says 0. `plist` no longer gave a warning.
- **`domutils` 4.1.2 with `css-select` 7.0.0** (through `react-native-svg`): the only ones inside the app itself. Always move these two
  together: `domutils` 4 under `css-select` 5 fails with "adapter.isTag is not a function", and the app tests don't notice (Jest can't load
  these packages, the app's bundler can). Checked by running `react-native-svg`'s own style code, and Android and iOS bundles.
- **`parse5` 8.1.1** (through `jest-expo` → `jsdom`): tests only.
- **`node-forge` 1.5.0** (through Expo's command-line tool, Dependabot PR 8): build tools only.
- **To check on the phone in the next build:** icons and the QR code.
- When `react-native-svg`, `jest-expo` or Expo bring these versions themselves, remove the overrides.

## 22. Pay: words for the collector who is owed money (owner, 24 Dec 2026) → next app build

`mobile/src/app/team/[id]/pay.tsx`: when the team owes the person who collects, it says he will pay himself back. As on the website:
"The team owes you ₹2,000. You collect the payments, so keep it from what players pay." Everyone else keeps "... will pay you back."

## 23. Home: "Next match" only for a match still to be played (owner, 24 Dec 2026) → next app build

As on the website: `isScheduled()` in `shared/teams.ts` (later days always; today only until the costs are shared). In `loadHomeRaw`
(`mobile/src/lib/data.ts`) pick `next` from the upcoming matches that are scheduled, and ask for `recent` up to and including today, without the
scheduled ones, so a match shared today shows as "Last match".

## 24. Home: the settled line (owner, 24 Dec 2026) → in the code, next app build

Done in `shared/teams.ts` and `mobile/src/app/(tabs)/home.tsx`: "₹1,044 of ₹1,044 settled" and "100%", counting money paid upfront. Check it on the
phone with a player who paid a match cost upfront and owes nothing: it must say 100%.

## 25. "|" instead of dots, and the match states (owner, 24 Dec 2026) → in the code, next app build

Done in the code: " | " as the separator everywhere, and the ⓘ on a match's status (now on Finalized too) lists all four states with this match's marked.
Still to do in the app: "Next match" (section 23), the ground on its own line on Match, "1 waived ⓘ" above the list.

## 26. Player's card and Match costs (owner, 24 Dec 2026) → next app build

As on the website. `mobile/src/components/PlayerCard.tsx`, a teammate's card: one line about paying on time (`streakText` from 2 matches, else the
percentage) and "Last played 24 Dec" (`lastPlayed` in `shared/teams.ts`). Match: no "Shared among 3 of 4" on a cost that opens (finalized).

## 27. Home: the match tickets (owner, 25 Dec 2026) → next app build

As on the website: teams, ground, "24 December, Thursday" (`dayAndWeekday` in `shared/format.ts`), "Players : 4" on Last match, a tick after "Paid", the team's
logo or initials behind Next match, bat and stumps behind Last match.

## 28. Paying and collecting (owner, 25 Dec 2026) → next app build

In the code already (`mobile/src/app/team/[id]/payments.tsx`): cash says "Cash handed over ⓘ" instead of "Look for this in your bank", and "Approving…".
Still to do, as on the website: "What was it for?" above the amount in Add a Cost with nothing picked; the match on each payment to check
(`matchesInReview`, `reviewMatchesText`); 3 payments in History first; Sent / In Review / Paid and the ball after paying; the In Review bar with the amount on
the right.

## 30. Home greeting, Archived matches, the app's name (owner, 25 Dec 2026) → next app build

In the code already: "Google Pay" once for a payment the captain recorded, "You're Captain & Treasurer". Still to do: Form's grade as a link to what it means (Home, Profile); the date and greeting on Home
(`homeGreeting` in `shared/format.ts`), the logo level with the team name's first line, the Archived section, and Settled and Archived as piles of tickets to swipe through
(website: `MatchStack.tsx`; words from `ticketShare` in `shared/ticket-share.ts`).

## 29. Colors: black and white, near-black night (owner, 25 Dec 2026) → next app build

Copy the tokens from `src/app/globals.css` to `mobile/src/theme/colors.ts`: charcoal and steel instead of green and cobalt, near-black night surfaces.
Also from the same day: the payment signs (tick, clock, cross in a solid circle) instead of the umpire's signals.

## 31. Disputes and Your Reports, step by step (owner, 27 Dec 2026) → next app build

As on the website (`src/components/ReportSteps.tsx`): "Rahul Sharma reported, 26 Dec", the problem, what it's about; then "CricSplit is checking" with a gold ring, or
"CricSplit decided, 27 Dec" and the decision. Words from `reportAbout` and `reportOutcome` in `shared/reports.ts`. Still being checked first. The match(es)
as rows to tap: `report_matches` (with the team for the captain, without for his own list) and `reportMatchRows`.

## 32. Photos (owner, 28 Dec 2026) → next app build

After cropping, a new photo or team logo shows Saving, then Updated, or Not Saved with Try Again. Tapping your photo opens it large with Remove and
Change Photo; a teammate's photo opens large from his player card. "Start a New Team" sits left of the bell on Teams.

## 33. Log in: the code screen at once (owner, 28 Dec 2026) → next app build

As on the website (`LoginForm.tsx`): after "Send code" the code screen opens immediately ("Sending your code to WhatsApp", then "Code sent"); if it's refused,
back to the number with the reason. Call `GET /api/auth/send-sms` when the number box is tapped, to wake the code sender.

## 34. Empty screens and instant answers (owner, 28 Dec 2026) → next app build

No teams yet: a "Start a New Team" button in the box on Home and Teams. No "All square. Nothing to pay." under ₹0 on Home. The collected ring shows a dash until
something is owed (`anythingOwed` from `collectSummary`). History, empty: "Every payment you approve, record or turn down is kept here." Who's Playing: In / Maybe /
Out change on the tap and go back with the reason if not saved. Money buttons keep waiting for the server.

## 35. Movement between screens (owner, 28 Dec 2026) → next app build

Tabs fade (150 ms), opening slides in from the right, back the other way. The app's own navigation can do both; no movement with Reduce motion.

## 36. Save once (owner, 28 Dec 2026) → next app build

In the code already: costs, recorded payments and pay-backs send the form's own number (`mobile/src/lib/save-key.ts`), so a second try after a dropped
connection can't save twice, and the message says so. To try on a phone: airplane mode right after tapping Save. Other saves still say "You're offline, so
this wasn't saved", which can be wrong when the connection drops mid-save: use `UNSURE` for those.

## 37. Time limits (owner, 28 Dec 2026) → next app build

In the code already (`timedFetch` in `mobile/src/lib/net.ts`): a call gives up after 20 s, a photo or screenshot after 60 s, and then says the same as with
no connection. Nothing to draw.

## 38. Saved, said at once (owner, 28 Dec 2026) → next app build

The website shows a green tick the moment a slide or a recorded payment is saved ("Dues Shared", "Payment Sent", "Payment Recorded, ₹300 from Neha") and
empties the record form. In the app: the same ticks, and check that the form is empty after recording, so a second tap can't record the money twice.

## 39. "Who paid for it?" when the captain isn't playing (owner, 29 Dec 2026) → done in the code, comes with the next app build

The cost screen started on the captain even when he wasn't in the list, and saved him. Now it asks (`shared/payers.ts`, used by `CostEditor`).

## 40. "Paid by you" on the payer's own screen (owner, 29 Dec 2026) → done in the code, comes with the next app build

The match's costs, the split text and extra costs say "you" to the person who paid; "(You)" has a capital Y. Look at it once on the phone.

## 41. "Paid back" on the match, and "Match ID :" (owner, 29 Dec 2026) → next app build

- "Match ID : M-..." and "Team ID : T-..." are done in the code.
- To build: a player who paid upfront shows a sign beside his amount ("To Get ₹30", then "Paid Back"); the details stand under the row, open at first, and a tap closes or opens them; also on My
  Share. The database gives it (`match_paybacks`, SQL `20261229150000_match_paybacks.sql`) and the words are shared (`shared/pay-back.ts`). Until then
  the app still says "team owes him ₹30" after he has been paid back.

## 42. Help pictures by day and by night (owner, 29 Dec 2026) → done in the code, comes with the next app build

Help and the welcome slides show the night pictures in Night (`guidePicture(id, c.dark)`; pictures come from the website, `/guide/<id>-night.webp`, so that
site must have them first). Two Help steps reworded (slide Submit; Review, "in the app: In Review"). Look at Help once in Day and in Night on the phone.

## 43. App 0.6.0: everything at once (owner, 29 Dec 2026) → **built on `beta` 30 Dec 2026, waiting for the owner's build**

**One round, one build** (owner: no batches). Built start to finish on `beta`, pushed as it goes; the owner builds 0.6.0 once at the end.

**The look:** the full Under Lights look on every app screen, copied from the **Live website** (the owner changed the approved design on the
website, so the website wins over `docs/under-lights` pictures; pictures only where the website gives no answer). Run the website here with test
data and take phone-sized pictures, light and dark, as the reference. The bottom bar stays the app's split dock (section 14, 0.5.7).

**Features built straight into the new look:** sections 15 to 20, 22, 23, 25, 26, 27, 28, 30, 31, 32, 33, 34, 35, 38, 41 (already in the code:
21, 24, 36, 37, 39, 40, 42).

**Native touches (Claude's list, 29 Dec; owner to confirm which):**
- Into 0.6.0: a vibration "language" (tick, tap, thunk, success, warning); Reanimated for animations; native screen movement with Android's
  predictive back; bottom sheets instead of centre pop-ups; cricket-ball pull to refresh; long-press quick actions; full brightness and screen
  awake while the Pay QR shows; app icon shortcuts (Pay, New match, Collect); add a match to the calendar.
- After 0.6.0: ticket opening into the match; fingerprint before money actions; opening instantly from saved screens.
- Later, each its own feature: home-screen widget; share a payment screenshot into CricSplit; code autofill; in-app update and review prompts.
- Match sounds stay parked (CricSplit-MATCH-SOUNDS).

**Push notifications (owner agreed 29 Dec, all five suggestions):**
- The bell stays; every bell item also pops up on the phone (same `notify()` item, same rules). The app asks permission after log-in, registers the
  phone (several per player; removed at log-out; dead ones cleaned up). A database webhook on new bell items tells our server, which sends through
  Expo and Firebase. Tapping opens the right screen and marks it read. Unread count on the icon where the phone supports it.
- 1. Four groups, each on or off in Profile and in Android settings: Payments (loudest), Matches and dues, Team, CricSplit (account safety can't be
  switched off).
- 2. Lock screen follows each phone's own privacy setting.
- 3. WhatsApp keeps sending the important ones as now; decide after the Play Store launch whether app users still need it.
- 4. Buttons on the notification (Approve / Not received) are a second step later; then they open the app at that payment to confirm, never
  approve blind.
- 5. Website pop-ups later; app first.
- Owner's part: a free Firebase project and its key uploaded to Expo (guided, never pasted to Claude); two SQL files (phones list, webhook), Beta
  then Live; a real pop-up test on his phone. Built last in the round so his setup doesn't hold up the rest.

**At the end:** all checks, version 0.6.0, build commands, one phone checklist including the ₹1 payments on Beta and a push test.

### Built (29–30 Dec 2026, 12 steps on `beta`; app version **0.6.0**)
- Steps 1–6: theme and kit, Home, Login, Teams and Team, Match (and split, costs), Payments, Pay, team Payments, Profile, Help,
  Notifications/Activity: the Live website's look (deb2c5c), compared picture by picture, light and dark.
- Step 7: Who's playing (17), Repeat last match (15), the three missing Admin switches. Step 8: Disputes and Your Reports step by step
  (31), a teammate's photo large (32). Step 9: Team Profile with folds, join link and Wants to Join (16), team logo Saving/Updated (32),
  the + menu (New match / Repeat / Ask), Start a Team with requests and the one-team rule (18, 19), Forgive-only write-off, Saved box
  after recording (38). Step 10: Admin home as the website's hub; each section its own page; App Switches page.
- Step 11, native touches: QR full brightness and awake; app icon shortcuts (Pay, New match, Collect); hold a match ticket or team card
  for quick actions; Add to calendar (match menu, Who's playing); Android predictive back; tabs fade; ball-red pull to refresh with a tick;
  vibration language (tap, tick, thunk, success, warning); bottom sheets.
  **Changed from the plan:** Reanimated not added (movement already runs on the phone's graphics side through the native driver; Reanimated
  would add a native library and its Babel step for no visible gain now). The pull to refresh is the phone's own spinner in ball red, not a
  drawn ball (a drawn one needs Reanimated). Both can come later.
- Step 12, push: **one** SQL file (`20261229200000_push_notifications.sql` + undo), not two: the database hands each new bell item to Expo's
  push service itself through pg_net (Supabase's own extension), so there's no webhook and no server step. Tapping a pop-up opens its screen
  and marks it read. Profile → Notifications (four switches; Account safety always on). Not done: cleaning up dead phones automatically
  (each phone re-registers on opening and is dropped on log-out; at most 5 per player); a number on the app icon.
- New native packages (need this build): expo-brightness ~58.0.3, expo-keep-awake ~58.0.4, expo-quick-actions ~6.0.2,
  expo-notifications 58.1.11.

### Owner, in this order
1. Firebase and Expo setup: `docs/MOBILE-APP.md` → "Push notifications (0.6.0)" (steps 1 and 2). Never paste anything into a chat.
2. SQL on `cricsplit-beta`: `supabase/migrations/20261229200000_push_notifications.sql`.
3. Build: on the PC `git pull`, `cd mobile`, `npm ci`, `npx eas-cli@latest build --profile preview --platform android`.

### Phone checklist (0.6.0 on Beta)
- **Look:** every tab and screen in light and dark; the bottom bar; large text.
- **Real money (paying screens changed):** ₹1 by QR with Google Pay, PhonePe and CRED (Paytm if at hand): the QR screen goes full bright
  and doesn't sleep; approve it; record a cash payment: the green Payment Recorded box.
- **Push:** allow notifications; from the website record ₹1 cash for yourself → pop-up within seconds; tap it → the right screen, bell item
  read. Profile → Notifications → Payments off → no pop-up, bell still rings. Log out → no pop-ups to this phone.
- **Who's playing:** + → Ask who's playing; answer In from another login; Create match ticks the In players; Add to calendar.
- **Repeat last match:** + → Repeat last match; untick a cost; create.
- **Team Profile:** join link (make, share in WhatsApp, open it on another phone, approve); logo change shows Saving then Updated.
- **Native:** hold the app icon (Pay / New match / Collect); hold a match ticket and a team card; Android back swipe shows the screen behind.
- **Admin:** home, tiles, App Switches page, players list.
- Then "ship it" for the website part (Help wording, shared files) and the SQL on Live (`cricsplit`) when you're happy.

### Fixes after the owner's 0.6.0 phone test (from 30 Dec 2026), page by page
**Home (30 Dec), done on `beta`, needs a new build:**
- Octagon inside the bell: Android's `elevation` shadow showing through see-through glass. The bell, back arrow, "…", glass pills and the
  board now use `boxShadow` (`GLASS_SHADOW`), in both modes. Never put `elevation` on something see-through (`design-rules.test.ts`).
- Match tickets: one fine edge all the way round; Last Match's photo is cut to the ticket's shape, notches included.
- Bottom bar: the sliding tabs' colours (`tabsSolid`, `tabsLens`) instead of ink; the lens always stays inside the bar.
- Page ending: `PavilionScreen flush` for every screen that ends in a `GroundSheet` or `PhotoPage`, so the page runs to the bottom.
- Updates: Notifications and Activity are one screen (`components/Updates.tsx`); a tab only switches, nothing loads again.

**Team (30 Dec), done on `beta`, needs a new build (the website part doesn't):**
- ⓘ tips, the Verified tick and the ⋮ menu open where all of them shows: below, else above, else moved over the button; one taller than
  the screen scrolls. One rule for both (`shared/place-note.ts`): the app's `components/Popover.tsx`, the website's `components/Tip.tsx`.
  The website's player ⋮ menu (`RowMenu`) opens upwards when the bottom of the screen would hide it.
- The pile of tickets (`components/MatchStack.tsx`) moves like the website's: the front one flies off to the left and slides back in at
  the bottom of the pile; a swipe to the right brings the one before in from the left. Every ticket stays mounted while it moves (it was
  rebuilt on each swipe, which flashed), and nothing is redrawn in the middle of a movement.
- Ticket edges and the page ending: the Home fixes above cover this page too (checked in pictures, day and night).
- "Collected" on the team board (app and website) rounds down, so it says 100% only when every rupee is in.

**Profile and notifications (30 Dec), done on `beta`, needs a new build (the website part doesn't):**
- Notifications: the coloured logo is the large icon beside the words (`largeIcon` in `app.config.ts`). The small icon is a new picture that
  fills its space (`scripts/notification-icons.mjs`), in the logo's colours; most Android phones still paint small icons in one flat colour,
  and an app can't change that.
- Open/close sections: the space round the content comes from `Fold` alone (`rows` for full-width rows). It was there twice, on Profile,
  Help, Closed Teams, Each Player's Share and Paid a Different Amount. Icons turn white on the black heading on Team Profile too.
- Appearance uses the same sliding tabs as everywhere else, with the website's words: Auto, Day, Night.
- Photo 10% smaller (79 to 71, app and website), so "Amandeep Singh" fits on one line at 360 dp.
- Log Out and Delete Account moved behind the three dots beside the bell (app and website).
- A tapped notification opens the news at once (`freshFor` in `lib/query.ts`): its screen forgets what the phone remembered and loads
  again, and everything else counts as old. Before, data loaded in the last 15 seconds was shown as it was. A pop-up that arrives while
  CricSplit is open also updates the screen in front.
- Every screen's end (30 Dec): checked on 40 screens and tabs. The strip below the page is gone, and the gap between the last line and the
  bottom bar is 32 px smaller (`bottom` in `PavilionScreen`).
- A player's card (tap his name in Squad, Match, Payments) is the website's: the ground, large photo, seal, role, Form ring, last played.
  It was left out of the 0.6.0 round. The Verified tick is the website's green seal everywhere.
- The last screens with the old look now match the website: Account on hold, Confirm It's You, Welcome, Please Update, Change Your Number,
  Your Logins, Delete Your Account, Report a Problem, and the "not found" screens. `PlainHead` is the website's `PlainPage` top.

**After the second 0.6.0 build (30 Dec, afternoon), done on `beta`; the app part needs a new build with `npm ci` first (new: expo-navigation-bar):**
- Login: the phone keyboard's own button followed no rules, so it could try a code before the Cloudflare check was done and the code sent.
  It now has the same rules as the Log In button (app and website). Supabase always refused to *send* a code without the check.
- Slide to submit (paying, sharing dues): dark with a spinner, then green with a tick, then the next screen. Never back to the start unless
  it was refused. In Review: the steps' lines reach their circles, and the grey is only behind the top.
- Every page ends on the grass and the rope, app and website (`Grass`, `GroundSheet`, `RopePage`). The white strip behind Android's own
  buttons is gone (`expo-navigation-bar`, `enforceContrast: false`). The app's grass picture has its fade built in (`scripts/app-grass.mjs`).
- App icon's long-press menu: white pictures on green (`scripts/shortcut-icons.mjs`).
- The pile of tickets is moved by JavaScript, and a new swipe finishes the last one first, so none gets stuck. Ticket edges are the same all round.
- "Active" is level with the arrow; player photos are level with the name in every list; no "Your Payments" on a player's Home (app and
  website); the bottom bar's selected tab has the same gap on every side.
- Adjust tab: Reopen and Archive Now side by side, one quiet and one dark, each with an icon and its own "working" look (app and website).
- Every button shows its states: `Press` in the app, base rules in `globals.css` on the website (hand, softer on hover, pressed, dim when off).

**After the third 0.6.0 build (30 Dec, evening), done on `beta`; the app part needs a new build. SQL first: `20261230120000_app_speed.sql` (Beta, then Live):**
- Swipe to the right: the left swipe backwards (the ticket comes in with the finger, leaning; the others step back). It couldn't be seen
  because a new ticket was drawn at the moment the movement began, and the phone skipped the frames. React now hears about a swipe only
  when the movement is over (`MatchStack.tsx`: never call `show` before or during a movement); the count changes at once.
- "Verified" / "Not Verified" in Login Details: solid with a sign (`VerifiedPill`, app and website), clear day and night.
- Speed. Measured on the owner's phone on 30 Dec, first open: Home 3.4 to 4.8 s, Team 1.6 to 2.1, Match 1.1 to 4.5, Payments 1.3 to 3.1, Team Profile
  1.5; opened again 0.1 to 0.2. Causes: 10 to 20 requests a screen, and slow sums on Payments.
  - One request per screen: `app_screen(screen, id)` (security invoker: the player's own rights and rules) for Home, Team, Team Profile,
    Payments and Match. `mobile/src/lib/one-trip.ts` hands its answers to the loaders in `data.ts`, which are otherwise unchanged; a
    piece that isn't in it is asked for by itself, and without the SQL everything works as before. A new read on one of these screens:
    add it to `app_screen` under the same name (`app_speed_test.sql` checks each piece against the separate question).
  - `team_payment_matches`, `team_reverse_until`, `match_pay_details`: once for the team instead of per player or payment.
    `team_roster`, `match_proofs`: no repeated look-ups. Same answers (compared on 60 random teams, for every player).
  - Read ahead (`preloadTabs`): Home alone first, then the tabs, then the last match, two teams and one team's Payments.
  - Next step: compare with Admin → Speed after the new build.

**Safari froze on a long list of old matches (website, 30 Dec, late evening), fixed on `beta`:** "See All" and "Show Older" with 36 tickets held the
page for 5 to 17 seconds in Safari's engine, and taps waited behind it. That was the "Show Older" test that failed now and then (not a lost
connection). Cause: the ticket's drop-shadow filter around its cut-out notches; the shadow alone or the notches alone are quick, and cutting them with
clip-path was as slow. Now plain box-shadows drawn behind the ticket (`.ticket::before`, `::after` in globals.css), same look. Measured in WebKit on
GitHub: 36 tickets about 10 s before, 1 s after; the test passed 20 of 20 (7 of 15 before). Not measured on a real iPhone.

**Security updates of packages (31 Dec 2026), on `beta`; phones get their part with the next build:** glob 15.0.14, minimatch 11.0.26 (with its two helper
packages), ws 8.23.4 and 7.5.16, js-yaml 4.3.3 and 3.15.3, and in the app ua-parser-js 1.0.42. `npm audit` 0 for website and app. glob and minimatch
are pinned in "overrides" of both `package.json` files (move them together). Some were 5 days old (exception to the two-week rule: they are the fix). CricSplit
doesn't use live connections (ws), and ws isn't in the website's built server files.

**Team requests and emails (1 Jan 2027), code on `beta`; phones get it with the next build:** asking to start a team goes through `POST /api/v1/teams/request` (the admin
gets an email and a WhatsApp at once; the app on phones now still works, and the admin's email then comes with the daily run). Adding an email that's on
another account, also as another way of writing the same Gmail address, says so (`email_in_use`).

## 0.7.0: share a payment screenshot into the app (1 Jan 2027; Android), on `beta`, waiting for its build

Owner's plan: CricSplit-PLAN-SHARE-TO-APP (GO 1 Jan, with reading the amount and UTR). This build also carries everything above that waited for one
(speed, swipe to the right, Verified, package security updates, team requests and emails). No SQL.
- **In Android's Share list** for JPG and PNG only (`expo-sharing` in `app.config.ts`; also `image/jpg`, which some apps wrongly say). The phone opens
  the app with `<scheme>://expo-sharing`; `+native-intent.tsx` takes the picture at once, logged in or not, and opens `/shared`.
- **`mobile/src/lib/shared-picture.ts`** holds it: first bytes checked, one copy in the app's cache, sent only on submit (`sendShared`, through
  `uploadProof`), deleted when sent, removed or left. Only `content://` addresses: a `file://` one could point at the app's own files.
- **Screens:** `src/app/shared.tsx` (My Payment or A Player's Payment only if both are possible; team, amount, UPI app, UTR, Submit for Review) and
  Record a Payment (`/team/<id>/payments?shared=<n>`, picture attached). Nothing is ever approved by itself.
- **Our own phone code, `mobile/modules/shared-picture`:** (1) tells a new share from an old one that Android hands over again (Expo's MainActivity drops
  the saved state, so it's read before the screen is made); an old one counts only while its picture was still waiting. (2) Reads the words with
  Google's ML Kit (bundled model, 16.0.1). Its automatic start is taken out of the manifest, so it runs, and reports to Google, only when a picture is shared.
- **The amount and UTR** (`shared/receipt.ts`): only to fill in the boxes. An amount needs ₹, Rs or INR in front (the reader often sees "₹500" as
  "2500"). More than he owes: what he owes stays, with "The picture seems to show …".
- **Privacy notice** names Google ML Kit and lists what Google receives. Change it with the reader. **Google Play's Data safety form must say the same.**
- **GitHub:** `.github/workflows/share-check.yml` builds a throwaway copy, checks its manifest, and shares a made-up receipt into it on a virtual phone.
  It can't log in, so submitting is covered by `shared.test.tsx` and the owner's own test.
- **Checked on the virtual phone (1 Jan 2027):** arrives with the app closed and open, survives Android closing the app during the login, UTR read. "₹500" was
  read as "7500", so expect the amount to be filled from the picture only sometimes; otherwise the box starts with what's owed and says so.
- **After the owner's phone test (1 Jan, 23:30), fixed on `beta`; needs a new build:**
  - Uploading a screenshot failed from the app everywhere, before anything was sent: Expo's own `fetch` refuses React Native's old `{ uri, name, type }`
    file, so the picture goes as an expo-file-system `File`. The code and Expo version were the same in 0.6.0. `proof.test.ts` now builds the form with Expo's own code. The
    error no longer blames the connection when it's our fault, and it goes to Sentry.
  - Google Pay waits for an answer after sharing, and Android then opened a second CricSplit inside Google Pay's window. The Share list now has our invisible
    `ShareActivity`, which hands the picture to CricSplit's own window. Never put MainActivity in the Share list.
  - Back after a share returns to the payment app (`lib/back-to-sender.ts`), also from Record a Payment while the picture is still there.
  - The keyboard covered the page (the app draws to the phone's edges, so Android no longer moves it): `lib/keyboard.ts`, in `PavilionScreen` and `FormScreen`.
  - The virtual phone now logs in on the local test server, shares from a stand-in payment app (`mobile/test/sender`), submits, and checks the database.

### After the second phone test (2 Jan 2027, owner "YES"), on `beta`; needs a new build and one SQL file

- **The same payment used twice** (website and app; `20270102110000_payment_doubts.sql`). He recorded one payment twice with the same Google Pay receipt: the
  two files differed, and only an exact copy was refused. Now `src/lib/server/proof-look.ts` keeps a 96 by 192 grey copy of each screenshot and
  compares it with the team's newest 60 (no point may differ by more than 24; measured: WhatsApp and re-saved copies 21 at most, real second
  payments 29 or more). Also checked: the UTR (also in "UPI details" of a recorded payment) and the CricSplit code read from a shared picture.
  **It only warns** the captain or treasurer (`shared/doubts.ts`): in "Check before you record" (`record_doubts`) and above Approve (`review_doubts`). Two
  real receipts can look almost the same, so never refuse because of it. Without the SQL everything works, without warnings.
- **The payer's name in the UPI note** (`payNote`): "CS-C78A8E Karan S, Sky Hawks v Spartan XI 1 Jan", 50 characters at most; the WhatsApp QR has the first name.
- **Every login starts on Home** (`nextScreen` in `lib/gate.ts`), whatever was open or whatever link opened the app; a waiting screenshot comes first.
  Found on the way: a notification tapped while the app was open was never forgotten, so after a logout it opened its page (often Pay) for
  whoever logged in next. `usePush` now forgets a tap once it's opened, and any tap from before a login.
- **Each share has its own number** (`ShareActivity`, `shareNumber`): one he finished never opens again.
- **Match squad list:** a name with one line under it stands centred beside the picture. **"New login"** opens `/account/logins`.
- **Pop-ups stay above the phone's own Back, Home and Recents buttons** (`ModalBackdrop`): on Android 11 they lay over the first-visit tour's Skip and Next.
- The virtual phone check runs on Android 15 and 11, and also logs in after a link and after a logout.
- **Match PDF** (owner, 2 Jan; website and app; `0fd57aa`): everyone but the admin's account sees "Match PDF: Coming Soon" (greyed out) once everyone has paid
  for the match (`matchSettled`): in the "•••" menu on the website, under the costs in the app. The admin's own download is unchanged, on any finalized match.
- **To watch:** an old shared picture was still on screen once after Back on the Android 15 phone (2 Jan); 18 more tries were clean. Cause not known.
- **Owner's phone test:** the list is in CricSplit-PLAN-SHARE-TO-APP, section 9. SQL on `cricsplit-beta` since 2 Jan; `cricsplit` only before the ship.
