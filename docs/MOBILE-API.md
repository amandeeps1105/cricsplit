# CricSplit mobile app: API map

Written for M1a (24 Nov 2026). The map every mobile slice follows. Keep it up to date: when a web action or page
changes, change its row here too.

The app is a **second client of the same backend**: same Supabase project (Beta or Live), same login, same database
rules. Two ways for the app to do something:

- **direct**: the app calls the database function (or reads the table) itself, with the player's own login, exactly
  as the website's server action does. The database checks everything (RLS for reads, security-definer functions for
  writes), so nothing new is needed on the server. Reproduce the website's small input checks and wording in the app.
- **server**: it needs something only our server has (WhatsApp or email sending, `CRON_SECRET`, PDF making). The app
  calls an `/api/v1/...` route on cricsplit.com. The route and the website's server action call the **same function**
  in `src/lib/server/<area>.ts`, so the rules and messages are identical.

Things the app never needs: `redirect`/`revalidatePath` (web page refreshes), cookies, `/auth/callback` (web Google
login), `SpeedCheck` timings (web only).

## `/api/v1` rules (built in M1a)

- `Authorization: Bearer <access token>` from the app's Supabase session. `src/lib/server/api.ts` builds a Supabase
  client acting as that player (the anon/publishable key plus his token; **never** the service key) and confirms the
  login with `auth.getClaims(token)`. No token, a bad one, or the public key itself: **401** `{ "error": "Please log in again." }`.
- JSON in, JSON out: `{ ok: true, ... }` or `{ error: "<same words as the website>" }` with 400. Crashes: 500
  `{ error: "Something went wrong. Please try again." }`. Responses are `Cache-Control: no-store`.
- Header `X-CricSplit-App: <version> (<android|ios>)`, e.g. `1.0.3 (android)`. Logged per request (route, status, time,
  app version; no personal data).
- The middleware skips `/api/v1` (it would otherwise redirect a cookie-less request to `/login`).
- Rate limits stay in the database.
- Pattern: `src/app/api/v1/<area>/route.ts` → `apiRoute(async (request, { supabase }) => ...)` → `src/lib/server/<area>.ts`.

### Routes so far

| Route | What | Shared code | Since |
|---|---|---|---|
| `GET /api/v1/me` | `{ playerId }` for this login (checks the token works) | `rpc me` | M1a |
| `POST /api/v1/profile` | `{ fullName, upiId, playerTypes }`: save profile, then send any UPI-change notice | `src/lib/server/profile.ts` `saveProfile` (also used by the web's `saveProfile` action) | M1a |
| `POST /api/v1/teams/players` | `{ teamId, name, phone }` → `{ ok, playerId }`: captain adds a player; WhatsApp invite to unregistered players (once per team) | `src/lib/server/teams.ts` `addPlayer` (also used by the web's `addPlayer` action) | M2 |
| `POST /api/v1/teams/request` | `{ name, city, players, heard }` → `{ ok }`: ask to start a team; the admin is told by email and WhatsApp | `src/lib/server/teams.ts` `requestTeam` (also the web's `askToStartTeam` action) | 1 Jan 2027 (next app build; an older app still asks the database directly, and the admin is told by the daily run) |
| `POST /api/v1/account/number` | `{ phone }` → `{ ok }`: step 1 of a number change; the link goes to the trusted email | `src/lib/server/account.ts` `requestNumberChange` (also the web's action) | M6 |
| `POST /api/v1/account/number-changed` | → `{ ok }`: after the new number's code, send the queued notices | `numberChanged` (also the web's) | M6 |
| `POST /api/v1/payments/confirm` | `{ paymentId }` → `{ ok }`: approve a payment; the player is told on WhatsApp | `src/lib/server/payments.ts` `confirmPayment` (also the web's action) | M4 |
| `POST /api/v1/adjustments` | `{ matchId, kind, amount, category, reason, paidBy, players, confirmBig }` → `{ ok }`: extra cost or refund on an archived match; players told on WhatsApp | `src/lib/server/adjustments.ts` `addAdjustment` (also the web's action) | M5 |
| `POST /api/v1/adjustments/close` | `{ adjustmentId, how: "cancel" \| "mistake", note }` → `{ ok }` | `closeAdjustment` (also the web's) | M5 |
| `POST /api/v1/adjustments/settle` | `{ adjustmentId, count, note }` → `{ ok }`: admin only | `settleAdjustment` (also the web's) | M5 |
| `POST /api/v1/admin/statement` | `{ matchId }` → `{ name, base64 }`: the admin's match PDF, for the app to save and share | `src/lib/server/statement.ts` `matchStatement` (also the web's `/api/statements/[match]`) | M7 |
| `POST /api/v1/admin/reminders` | → `{ ok }`: send every reminder that's due now (admin only; WhatsApp) | `src/lib/server/admin.ts` `runDueReminders` (also the web's action) | M7 |
| `POST /api/v1/account/session` | → `{ ended, check }`: right after login and when the app comes to the front; this becomes the account's one app login (an older one ends) and the "new login" email goes out. `ended`: log out now. `check`: `"dormant"` → email-code screen first; `"admin"` → email code before admin screens | `src/lib/server/sessions.ts` `claimSession` + `afterLogin` (the web does the same in `src/middleware.ts` and `LoginForm`) | S2 |
| `POST /api/v1/account/email-code` | → `{ ok }`: email a 6-digit code (number unused 6 months, or admin) | `sendEmailCode` (also the web's `EmailCodeCheck`) | S2 |
| `POST /api/v1/account/email-code/check` | `{ code }` → `{ ok }` | `checkEmailCode` (also the web's) | S2 |
| `POST /api/v1/payments/record` | `{ teamId, playerId, direction: "in"\|"out", method: "upi"\|"cash", amount, date (YYYY-MM-DD), note?, proof?, saveKey? }` → `{ ok }`: record a payment or a pay-back (UPI pay-back needs `proof`); the player is told on WhatsApp | `src/lib/server/payments.ts` `recordPayment` (also the web's action) | 11 Dec 2026 (app 0.5.3) |
| `POST /api/v1/payments/reject` | `{ paymentId, reason, neverArrived }` → `{ ok }`: Not received / reverse; WhatsApp unless "my mistake" | `src/lib/server/payments.ts` `rejectPayment` (also the web's action) | M4 |
| `POST /api/v1/payments/screenshot` | multipart `file` (JPG, shrunk on the phone), `team`, `hash` (SHA-256 of the original, 64 hex), optional `player` (captain recording) → `{ path }` for `claim_payment`/`record_payment` `p_proof` or `replace_payment_proof`; the server checks and re-draws it into `payment-proofs` | `src/lib/server/payment-proof.ts` `handleProofUpload` (also the web's `/api/payments/screenshot`); the app: `mobile/src/lib/proof.ts` | T (app 0.5.2) |

## Before login (logged out)

| What | How | Kind |
|---|---|---|
| App version check | read `app_config` (`platform, min_supported_version, latest_version, update_message, update_url`; select these columns, not `*`) or `rpc app_update_required(platform, version)` | direct (anon) |
| Sign-ups paused? | `rpc signups_open` | direct (anon) |
| Send login code | `auth.signInWithOtp({ phone })`; the Supabase "Send SMS" hook calls `/api/auth/send-sms`, which sends the WhatsApp code (nothing new) | direct |
| Enter the code | `auth.verifyOtp({ phone, token, type: "sms" })` | direct |
| Google login | later slice (needs the final signing keys; native Google sign-in, then `signInWithIdToken`) | direct |
| Landing announcement | `rpc current_announcement('landing')` (web landing only) | direct |
| Match PDF check (`/check/<code>`) | `rpc check_statement` (opens the website) | direct |

## After login: gates (same order as `src/middleware.ts` and `src/app/dashboard/page.tsx`)

1. No verified phone on the login (Google users): verify a number first (`/verify-phone`: `auth.updateUser({ phone })`
   then `verifyOtp(type "phone_change")`). Direct. (Later slice, with Google.)
2. `rpc my_hold` returns a row → On hold screen (same text as `/on-hold`). Direct.
3. `profiles.history_consent_at` empty → Welcome. Direct.
0. (Security round, group 2) `POST /api/v1/account/session` first: `ended` → sign out; `check: "dormant"` → the email-code
   screen (`/email-check` on the web), nothing else works until then (`me()` is empty). "Your logins": `rpc my_logins`;
   "Log out the others": `rpc log_out_everywhere`, which ends every OTHER login, so the phone stays logged in (both
   direct). In the app: `checkLogin` in `mobile/src/lib/session.tsx` (a 401 also signs out: the login has gone).

## Server actions

### Welcome and profile

| Action (file) | Database | Server-only work | Kind |
|---|---|---|---|
| `completeProfile` (`src/app/welcome/actions.ts`) | `update_my_profile`, `accept_history_visibility` | none (a first UPI ID isn't a change, no notice) | direct |
| `saveProfile` (`src/app/profile/actions.ts`) | `update_my_profile` | `notifyAccountChanges` (WhatsApp + email "UPI ID changed/removed") | **server** `POST /api/v1/profile` ✅ |
| `setMyAvatar` (`src/app/profile/actions.ts`) | Storage `avatars` upload/remove (policies "avatars: owner …"), `set_my_avatar` | none | direct |
| `signOut` (`src/app/dashboard/actions.ts`) | `auth.signOut()` | none | direct |
| Email add/change (`src/app/profile/EmailRow.tsx`) | `auth.updateUser({ email })`, `cancel_email_change`, `my_email_trust`; needs a fresh code (`ConfirmItsYou`) | the email links open `/auth/confirm` on the website, which sends the notices | direct (links stay on the web) |
| "Confirm it's you" (`src/components/ConfirmItsYou.tsx`) | `signInWithOtp` + `verifyOtp` to the current number (the database then checks `recently_signed_in`) | none | direct |
| `requestNumberChange` (`src/app/profile/number/actions.ts`) | `request_number_change(p_new_phone, p_key)`, `cancel_number_change` on failure | `CRON_SECRET` as `p_key`, email by Resend | **server** `POST /api/v1/account/number` ✅ |
| `cancelNumberChange` | `cancel_number_change` | none | direct |
| Code to the new number (`NumberChange.tsx`) | `auth.updateUser({ phone })`, `verifyOtp(type "phone_change")`, `my_number_change` | `/api/auth/send-sms` refuses unless the email link was confirmed (unchanged) | direct |
| `numberChanged` | none | `notifyAccountChanges` | **server** (slice 2/6) |
| `confirmChange` (`src/app/account/confirm-change/actions.ts`) | `confirm_contact_change`, `preview_contact_change` | opened from the email, in a browser | web only |
| `deleteMyAccount` (`src/app/profile/delete/actions.ts`) | `recently_signed_in`, Storage `avatars` remove, `set_my_avatar(null)`, `request_account_deletion`, then `signOut` | none | direct |
| `cancelDeletion` | `cancel_account_deletion` | none | direct |

### Teams (`src/lib/actions/teams.ts`)

| Action | Database | Server-only work | Kind |
|---|---|---|---|
| `createTeam` | `create_team` | none | direct |
| `renameTeam` | `rename_team` | none | direct |
| `addPlayer` | `add_player` | `notifyInvite` (WhatsApp `cricsplit_team_invite` for players never logged in; `invite_message_data`, `log_message`) | **server** `POST /api/v1/teams/players` ✅ |
| `setAutoReminders` | `set_auto_reminders` | none | direct |
| `setTreasurer` | `set_treasurer` | none | direct |
| `removePlayer` | `remove_player` | none | direct |
| `transferCaptaincy` | `transfer_captaincy` | none | direct |
| `setTeamLogo` (+ `TeamLogo.tsx` upload) | Storage `team-logos`, `set_team_logo` | none | direct |
| `closeTeam` / `reopenTeam` | `close_team` / `reopen_team` | none | direct |
| `deleteTeam` | `delete_team` | none | direct |
| `writeOffDues` | `write_off_dues` | none | direct |

### Matches and costs (`src/lib/actions/matches.ts`)

| Action | Database | Kind |
|---|---|---|
| `createMatch` | `create_match` | direct |
| `createMatch` with costs ("Repeat last match") | `create_match_with_costs` | direct (not in the app yet) |
| `shareJoinLink`, `stopJoinLink`, `askToJoin`, `answerJoinRequest` (team join link) | `share_join_link`, `stop_join_link`, `ask_to_join`, `answer_join_request` | direct (not in the app yet) |
| `saveAvailability`, `cancelAvailability`, `answerAvailability` (Who's playing) | `ask_availability` / `change_availability`, `cancel_availability`, `answer_availability` | direct (not in the app yet) |
| `createMatch` from Who's playing | `create_match_from_question` | direct (not in the app yet) |
| `askToStartTeam` (team requests) | `ask_to_start_team` | direct (not in the app yet) |
| `adminAnswerTeamRequest` | `admin_answer_team_request`, then WhatsApp and email | **server** (no route yet; website only) |
| `updateMatchPlayers` | `update_match`, `set_participants` | direct |
| `setWaiver` | `set_participant_waiver` | direct |
| `saveExpense` | `save_expense` (amount via `parseRupees`, shared) | direct |
| `deleteExpense` | `delete_expense` | direct |
| `finalizeMatch` | `finalize_match` | direct |
| `deleteMatch` | `delete_match` | direct |
| `reopenMatch` | `reopen_match` | direct |

None sends a message (bell items are written by database triggers), so all are direct.

### Payments (`src/lib/actions/payments.ts`)

| Action | Database | Server-only work | Kind |
|---|---|---|---|
| `claimPayment` | `claim_payment` (UTR checks `cleanUtr`/`isValidUtr`, `PAY_OPTIONS`: move to `shared/`) | none | direct |
| `confirmPayment` | `confirm_payment` | `notifyPaymentApproved` (WhatsApp `cricsplit_payment_approved`; `payment_message_data`, `log_message`) | **server** `POST /api/v1/payments/confirm` ✅ |
| `rejectPayment` | `reject_payment` | `notifyNotReceived` (WhatsApp `cricsplit_payment_not_received`; `not_received_message_data`, `log_message`) | **server** `POST /api/v1/payments/reject` ✅ |
| `recordPayment` | `record_payment` | `notifyPaymentRecorded` (WhatsApp `cricsplit_payment_recorded` / `cricsplit_money_sent` / `cricsplit_money_sent_screenshot`) | direct today; **server** `POST /api/v1/payments/record` from 0.5.3 |
| `restorePayment` | `restore_payment` | none | direct |
| `recordHandover` | `record_handover` | none | direct |
| `settleWriteOff` | `settle_write_off` | none | direct |

### Archives and adjustments (`src/lib/actions/adjustments.ts`)

| Action | Database | Server-only work | Kind |
|---|---|---|---|
| `archiveMatch` | `archive_match` | none | direct |
| `addAdjustment` | `add_adjustment` | `notifyAmountChanged` (WhatsApp `cricsplit_amount_changed`; `adjustment_message_data`, `log_message`) | **server** `POST /api/v1/adjustments` ✅ |
| `closeAdjustment` | `correct_adjustment` or `cancel_adjustment` | `notifyAmountChanged` | **server** `POST /api/v1/adjustments/close` ✅ |
| `questionAdjustment` | `question_adjustment` | none | direct |
| `answerQuestion` | `answer_question` | none | direct |
| `withdrawQuestion` | `withdraw_question` | none | direct |
| `settleAdjustment` (admin) | `admin_settle_adjustment` | `notifyAmountChanged` when cancelled | **server** `POST /api/v1/adjustments/settle` ✅ |

### Notifications

| What | Database | Kind |
|---|---|---|
| Bell count (`HeaderBell.tsx`) | `my_bell_status` | direct |
| List (`/notifications`) | `notifications` table (own rows), `recent_announcements` | direct |
| Tap an item (`/notifications/<id>` route) | `open_notification` (returns the link; map it to an app screen) | direct |
| `markAllRead` (`src/lib/actions/notifications.ts`) | `mark_notifications_read(null, true)` | direct |

### Admin (`src/lib/actions/admin.ts`, last slice)

| Action | Database | Server-only work | Kind |
|---|---|---|---|
| `adminRenameTeam`, `adminSetCaptain`, `adminFixPlayer`, `adminMergePlayers`, `adminRefreshGrades` | `admin_rename_team`, `admin_set_captain`, `admin_fix_player`, `admin_merge_players`, `admin_refresh_grades` | none | direct |
| `adminDeletePlayer` | `is_admin`, `admin_request_deletion`, Storage `avatars` remove ("avatars: admin deletes") | none | direct |
| `adminSetSwitch`, `adminSetCanCreateTeams` | `admin_set_switch`, `admin_set_can_create_teams` | none | direct |
| `adminPostAnnouncement`, `adminEndAnnouncement` | `admin_post_announcement`, `admin_end_announcement` | none | direct |
| `adminUndoContactChange` | `admin_undo_contact_change` | none | direct |
| `adminSetAppVersion` | `admin_set_app_version` (new in M1a) | none | direct |
| `adminRunReminders` | `admin_due_reminders`, `log_message` | WhatsApp sends (`runReminders`) | **server** `POST /api/v1/admin/reminders` ✅ |
| `adminTestError` | `is_admin` | throws on the web server for Sentry | web only (the app tests its own Sentry) |
| Match PDF (`POST /api/statements/[match]`) | `admin_match_statement` | PDF made on the server (`statement-pdf.ts`, fonts) | **server** `POST /api/v1/admin/statement` ✅ |
| Admin two-step check (`admin/layout.tsx`) | `admin_check` (fresh WhatsApp code within 30 minutes) | none | direct |

## Page data loaders (all direct: reads go through RLS or read functions)

| Screen (web page) | Database reads | App slice |
|---|---|---|
| Home (`dashboard/page.tsx`) | `getMyProfile` (`me`, `profiles` columns in `src/lib/profile.ts`, `my_private_details`), `player_dues`, `getMyTeams` (`team_members`, `teams`), `matches` (next and last), `getCreationAccess` (`app_settings`, `is_admin_account`, `can_i_create_teams`), `my_hold`, `payments` (status claimed), `my_questioned_adjustments`, `current_announcement('home')`, `my_activity` | 1 (placeholder: profile, Form, hold, consent), 2 (the rest) |
| Welcome (`welcome/page.tsx`) | `getMyProfile`, `my_hold`, `player_dues` | 1 |
| On hold (`on-hold/page.tsx`) | `my_hold` | 1 |
| Profile (`profile/(tab)/page.tsx`) | `getMyProfile`, `auth.getUser`, `is_admin_account`, `my_email_trust`, `my_on_time_streak`, `my_upi_status` | 2 |
| Change number (`profile/number`) | `auth.getUser`, `my_number_change` | 2/6 |
| Delete account (`profile/delete`) | `my_deletion_check` | 6 |
| Teams list (`teams/(tab)`) | `getMyTeams`, `getCreationAccess`, `player_dues`, `team_members` | 2 |
| New team (`teams/new`, `new`) | `getCreationAccess`, `getMyTeams` | 2 |
| Team (`teams/[id]`) | `getTeam` (`teams`), `team_roster`, `matches`, `team_match_progress`, `expenses` (totals), `expense_shares` (mine), `team_dues`, `player_dues`, `me`, `getCreationAccess` | 2/3 |
| Squad (`teams/[id]/players`) | `getTeam`, `team_roster`, `team_dues`, `payments` (not received), `team_lifecycle`, `team_deletion_requests`, `team_former_players`, `write_off_cover_options` | 2/5 |
| New match (`teams/[id]/matches/new`) | `getTeam`, `team_roster`, `matches` (last players), `getCreationAccess` | 3 |
| Match (`matches/[id]`, `/edit`, `/expenses/...`) | `matches`, `match_participants`, `expenses`, `expense_shares`, `team_roster`, `team_match_progress`, `match_adjustment_list`, `match_paid_status`, `match_unpaid`, `is_admin`, `is_admin_account` | 3/5 |
| Pay (`teams/[id]/pay`) | `getTeam`, `team_roster`, `player_dues`, `players_owed`, `payments`, `upi_for_payment`, `upi_recently_changed` | 4 |
| Team payments (`teams/[id]/payments`) | `getTeam`, `team_roster`, `team_dues`, `payments`, `payments` (not received), `upi_for_payment`, `is_admin` | 4 |
| My payments (`payments`) | `getMyTeams`, `payments`, `player_dues` | 4 |
| Notifications (`notifications`) | `notifications`, `recent_announcements` | 2 |
| Help, Privacy, Terms, Licences | none (static text; the app opens Privacy and Terms on the website) | 1/6 |
| Admin pages (`admin/*`) | `admin_check`, `admin_overview`, `admin_attention`, `admin_weekly_money`, `admin_nav_timings`, `admin_players`, `admin_find_players`, `admin_possible_duplicates`, `admin_blocked_from_teams`, `admin_team_list`, `team_roster`, `admin_matches`, `teams`, `admin_activity`, `admin_announcements`, `admin_messages`, `admin_contact_changes`, `app_config` | 7 |

## What's in the app so far

| Slice | Screens | Reads | Changes |
|---|---|---|---|
| 1 (M1) | Login, On hold, Welcome | `signups_open`, `me`, `profiles`, `my_private_details`, `my_hold`, `player_dues`, `app_config` | Supabase Auth OTP; `update_my_profile`, `accept_history_visibility` |
| 2 (M2) | Home, Teams, team, team profile / squad, new team, Notifications, Profile | as the website pages above (`mobile/src/lib/data.ts`) | `create_team`, `rename_team`, `set_auto_reminders`, `set_treasurer`, `remove_player`, `transfer_captaincy`, `close_team`, `reopen_team`, `delete_team`, `mark_notifications_read`, `open_notification`, `set_my_avatar` + Storage `avatars`; server: `/api/v1/teams/players`, `/api/v1/profile` |
| 3 (M3) | "+" chooser, New match, Match, Edit match, Add / Edit cost | `matches`, `match_participants`, `expenses`, `expense_shares`, `team_roster`, `team_match_progress`, `match_adjustment_list`, `match_paid_status`, `match_unpaid` | `create_match`, `update_match`, `set_participants`, `set_participant_waiver`, `save_expense`, `delete_expense`, `finalize_match`, `delete_match`, `reopen_match`, `archive_match`, `set_team_logo` + Storage `team-logos` |
| 4 (M4) | Payments tab, Pay your dues, a team's Payments | `player_dues`, `payments`, `team_roster`, `team_dues`, `upi_for_payment`, `upi_recently_changed`, `players_owed`, `is_admin` | `claim_payment`, `record_payment`, `restore_payment`, `record_handover`, `settle_write_off`; server: `/api/v1/payments/confirm`, `/api/v1/payments/reject` |
| 5 (M5) | Adjustments on a match, write-offs on the team profile | `match_adjustment_list`, `is_admin`, `write_off_cover_options` | `question_adjustment`, `answer_question`, `withdraw_question`, `write_off_dues`; server: `/api/v1/adjustments`, `/close`, `/settle` |
| 7 (M7) | Admin (all sections), Match PDF | `admin_check`, `admin_overview`, `admin_attention`, `admin_players`, `admin_find_players`, `admin_possible_duplicates`, `admin_blocked_from_teams`, `admin_team_list`, `team_roster`, `admin_matches`, `admin_activity`, `admin_messages`, `admin_contact_changes`, `admin_announcements`, `admin_nav_timings`, `admin_weekly_money`, `app_config`, `is_admin_account` | the `admin_*` changes above, `add_player`, `remove_player`, `delete_team`; server: `/api/v1/admin/statement`, `/api/v1/admin/reminders` |
| 6 (M6) | Help, email on Profile, Change your number, Delete account | `my_email_trust`, `my_number_change`, `my_deletion_check`, `recently_signed_in` | `auth.updateUser` (email, phone), `verifyOtp phone_change`, `cancel_email_change`, `cancel_number_change`, `request_account_deletion`, `cancel_account_deletion`; server: `/api/v1/account/number`, `/number-changed` |

Code both apps share (`shared/`): money maths (`money/`), positions and roles (`teams.ts`), match stages (`matches.ts`),
the match screen's sums and the cost pad (`match-view.ts`), Pay and Payments sums (`payments.ts`), admin reads (`admin.ts`, `admin-activity.ts`), the Help guide and questions (`guide.ts`),
WhatsApp texts (`share.ts`), payment labels (`upi.ts`), wording (`login.ts`, `welcome.ts`), error text (`errors.ts`).

## Server-only work today (why a row is "server")

| Where | What | Secret it needs |
|---|---|---|
| `src/lib/notify.ts` | WhatsApp: payment approved, not received, team invite, amount changed, dues reminders; account notices | `WHATSAPP_*` (Meta token) |
| `src/lib/account-notice.ts`, `src/lib/email.ts` | "UPI ID / number / email changed" notices by WhatsApp and email | `WHATSAPP_*`, `RESEND_API_KEY` |
| `src/app/profile/number/actions.ts` | the number-change email link | `CRON_SECRET` (as the database key), `RESEND_API_KEY` |
| `src/app/api/cron/reminders/route.ts` | the daily reminders and waiting notices (Vercel Cron) | `CRON_SECRET` |
| `src/app/api/auth/send-sms/route.ts` | WhatsApp login codes (Supabase hook) | hook secret, `WHATSAPP_*` |
| `src/app/api/statements/[match]/route.ts` | match PDF | none (admin login), heavy fonts |
| Sentry (`src/lib/error-reporting.ts`) | web error alerts; the app reports its own errors with the React Native SDK (tags `mobile-beta` / `mobile-live`) | DSN only |

## Signing keys (to do when the Play account exists)

EAS manages the Android upload/signing key for internal builds. When App Links and WhatsApp one-tap codes are set up:
add the SHA-256 of the **EAS key and Play's app signing key** to `public/.well-known/assetlinks.json` and to the
`cricsplit_login` template's one-tap settings (package `com.cricsplit.app.beta` on Beta first, then `com.cricsplit.app`).
