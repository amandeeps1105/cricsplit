# CricSplit: Data Protection and Security

CricSplit stores people's phone numbers, UPI IDs and payment records. This document sets out what is stored, who can see it, how it is protected, and what has to be in place before each stage of launch. It follows the principles of India's Digital Personal Data Protection Act, 2023 (DPDP): collect only what's needed, use it only for its stated purpose, ask for consent, keep it secure, and respect people's rights over their data.

## 1. What we store, and why

| Data | Why it's needed | Stored where |
|---|---|---|
| Name, photo | Showing players in teams | `profiles` |
| Phone number | Login (WhatsApp OTP), adding players, reminders | `profiles`, Supabase Auth |
| UPI ID | So teammates can pay the treasurer, and refunds | `profiles` |
| Email (Google login only) | Backup login | Supabase Auth only, **not** copied into the app's tables |
| Match shares, payments, UTR numbers | Working out dues | `expense_shares`, `payments` |
| Form and stats | Public reliability rating | `profiles` (cached) |
| Change history | Trust and disputes | `audit_log` |

**Not collected:** no addresses, dates of birth, bank account numbers, card details, contacts or location. Money never passes through CricSplit; players pay each other directly by UPI or cash.

## 2. Who sees what

| Data | Self | Teammates | Captain / Treasurer of the player's teams | Any logged-in user | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Name, photo, role | ✅ | ✅ | ✅ | ✅ (score card) | ✅ |
| Form, tier, stats | ✅ | ✅ | ✅ | ✅ (one player at a time) | ✅ |
| Phone number | ✅ | ❌ | ✅ | ❌ | ✅ |
| UPI ID | ✅ | Captain's and treasurer's only | ✅ | ❌ | ✅ |
| Team name and logo | ✅ | ✅ | ✅ | ❌ (logo file is at a public, unguessable address) | ✅ |
| Dues and payments | ✅ | ❌ | ✅ (all teams, after consent) | ❌ | ✅ |

The app can only point a player's photo, or a team's logo, at a file in that player's or team's own folder, so nobody can plant an outside image (for example a tracking pixel).

Team logos live in the `team-logos` storage bucket: public to read, max 512 KB, WebP/PNG/JPEG only, and only the team's captain can upload, replace or delete files in that team's folder (checked by a storage policy). The app shrinks the image to a 320 px WebP in the browser before upload, which also strips photo metadata such as location.

Admin tools are database functions that check `is_admin` themselves, so hiding the page isn't the only protection. Each admin change is written to the audit log with what changed. A registered player's number can't be changed by the admin (it's his login).

**UPI IDs are encrypted and masked (decided 8 Nov 2026).** The real UPI ID is stored encrypted (pgcrypto) with a key kept in Supabase Vault (`cricsplit_upi_key`; never delete it, or every saved UPI ID is lost). The table keeps only a masked copy (`am••••@okhdfc`), which is all anyone sees, admin included. The real ID is released by `upi_for_payment()` only to pay: the collector's ID to his team's players, and a player's ID to his team's collector (to pay him back), and only ever placed inside the UPI payment link, never shown as text. A player sees his own in full in Profile. The WhatsApp match message links to the Pay screen instead of including a UPI ID. Limits: whoever pays someone necessarily receives their UPI ID (the UPI app needs it), and whoever controls both Supabase and Vercel can decrypt.

**Phone numbers are masked (decided 8 Nov 2026)** as `+91 ••••• •3210` for everyone except the owner, admin included. They can't be read from the profiles table directly. A team's captain/treasurer still receives his players' numbers so the WhatsApp reminder and invite buttons work; the app shows them masked and uses them only inside those links.

The public score card can only be looked up **one player at a time**. There is no way to list or download all players.

These rules are enforced **inside the database**, not just hidden in the app's screens. Someone who bypasses the app and queries the database directly still gets only what this table allows. Automated tests in `supabase/tests/permissions_test.sql` check each row of this table.

## 3. How it's protected

**Access control**
- Every table has row-level security switched on. Logged-in users can only read; every change goes through a database function that checks their role and validates the data.
- Internal columns (login ID, admin flag) are hidden from users even on rows they can see.
- Captains and treasurers can only look up players who are or were in their team. There's no searching the whole app.

**Login**
- WhatsApp OTP, with Google as a backup. No passwords to leak.
- A captain-created profile is linked to a login only **after** the OTP is confirmed.
- Supabase Auth handles sessions, token refresh and OTP expiry.

**Encryption**
- **In transit:** HTTPS everywhere (Vercel and Supabase).
- **At rest:** Supabase encrypts its database and file storage.

**Secrets**
- API keys, the WhatsApp token and the database password are never stored in the code or on GitHub. They live in Vercel and Supabase settings.
- The Supabase service-role key (which bypasses the permission rules) is used only on the server, never sent to a browser.

**Software**
- Dependencies are kept on patched versions. GitHub Dependabot alerts flag new vulnerabilities.
- Each update is tested before it goes live.

**Records**
- Every change to teams, members, matches, expenses and payments is logged with who made it.
- Payments are rejected or reversed, never deleted, so the money trail stays complete.

**Hardening (19 Nov 2026)** (from a 20-point review; migration `20261119140000_security_hardening.sql`)
- **Clean text:** names, team names, opponents, reasons and notes are normalised (NFKC), stripped of hidden
  characters and squashed to single spaces in the database before saving. Names may not mix English letters
  with lookalike Greek or Cyrillic ones. Same names are allowed.
- **No links in WhatsApp text:** player and team names, opponents and adjustment reasons refuse web
  addresses, email addresses and UPI IDs. Every WhatsApp template value is also cleaned just before sending.
- **Secrets compared in constant time:** `CRON_SECRET` in the app (`safeEqual`) and `cron_key_ok` in the
  database (through SHA-256); the WhatsApp hook already used `timingSafeEqual`.
- **Form views** (`score_dues`, `score_credits`) run with `security_invoker`, so they never skip row rules.
- **Limits per person** (`rate_limits`, changeable without code): 10 payments for review an hour, 60 players
  added an hour, 5 teams and 20 matches a day, 10 questions an hour. The admin isn't limited.
- **Login code limits** (25 Nov 2026, `login_code_allowed()`, limits in `rate_limits`): the WhatsApp code sender
  counts every code: 5 an hour and 10 a day per number, 300 an hour for the whole site. Only a one-way
  fingerprint of each number is kept, for one day. If the count can't be checked the code still goes (logged),
  so a database hiccup can't lock everyone out.
- **Login bot check** (25 Nov 2026, Cloudflare Turnstile): website login and the app (through `/bot-check`) send a
  Turnstile answer with each code request; Supabase checks it before any code is sent. Off until
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set in Vercel, then switched on in Supabase Auth (CAPTCHA protection,
  with the secret key). Order matters: site key first, then Supabase, Beta first.
  Since 28 Dec 2026 (beta) it loads when the number box is used, or at the latest when "Send code" is tapped; no code request goes out without it.
- **Internal helpers** `match_archived()` and `match_original_total()` can't be called by players (25 Nov 2026).
- **Error relay** (`/monitoring`): our own pages only, 64 KB max, 30 reports a minute per sender.
- **Time limits on outside services** (5 Dec 2026, `src/lib/wait-limits.ts`): the server stops waiting for Meta
  after 10 s (login codes 3.5 s, inside Supabase's 5 s hook limit), Resend after 10 s, Sentry after 5 s, and the
  landing announcement after 3 s. Giving up counts as an ordinary failed send (logged in Admin → Messages,
  never blocks a save, never marks a player "Not on WhatsApp"). A message Meta was slow to confirm may still
  arrive. Any new outside call must get a limit too. Calls to our own Supabase have none on purpose: cutting a
  save off midway could say "failed" for something that was saved.
- **Lock on Live** (6 Dec 2026, GitHub ruleset "Protect Live (main)"): `main` only accepts commits on which the
  checks "Website tests passed" and "Mobile app tests passed" succeeded; no force-push, no deletion, nobody may bypass
  it. So untested code can't reach cricsplit.com, whoever pushes. The full test set also runs every night on `main`.
  A commit message containing the words skip and ci in square brackets makes GitHub skip the tests, so never write it.
- **To check in the dashboards (Amandeep):** switch off `pg_graphql` (unused); Auth code limits and expiry;
  the views' grants on Live; storage bucket limits on Live; Vercel domains; no account linking by email.

## 4. Consent and transparency

- At first login, the player sees and accepts: *"Your payment history is visible to captains and treasurers of teams you join."* (`history_consent_at`)
- A short privacy notice explains what's stored and why, linked from the login page.
- Players added by a captain have their name and phone number stored before they sign up. They're told this, and given the choice to correct or delete it, when they first log in.

## 5. Player rights

| Right | How it works |
|---|---|
| See their data | My Dashboard and their own history page |
| Correct it | Edit their name, UPI ID and photo. Captains can fix a wrong name or number only until the player verifies. |
| Erase it | Request from Settings, or by emailing hello@cricsplit.com. See section 7. |
| Complaints | hello@cricsplit.com, answered within 7 days |

## 6. Checklist by stage

**Now (during development)**
- [x] Row-level security on all tables, with writes only through role-checked functions
- [x] Data minimisation: no email copy, phones and UPI IDs hidden from teammates, no player listing
- [x] Permission tests run against a real database
- [x] Secrets kept out of the code
- [x] Patched dependencies
- [x] Account deletion that protects unpaid dues
- [ ] Two-factor authentication on GitHub, Vercel, Supabase, Cloudflare, GoDaddy, Hostinger (hello@cricsplit.com inbox), Resend and Meta *(Amandeep)*
- [ ] Dependabot alerts on the GitHub repo *(Amandeep)*

**While building login and screens**
- [x] Limits on login codes per number and for the whole site (our own, in the code sender)
- [ ] Bot check on login: Cloudflare Turnstile keys in Vercel and Supabase *(Amandeep)*
- [ ] Supabase Auth rate limits checked (codes sent, code checks per IP) *(Amandeep: Authentication → Rate Limits)*
- [x] Security headers (content security policy, frame protection, HSTS)
- [x] Profile photos: `avatars` bucket, public to read (agreed: photos are on the public card), 512 KB max, WebP/PNG/JPEG only; only the player can write to his own folder; resized to 400 px WebP in the browser, which strips location metadata. Old photos are deleted when replaced.
- [ ] When an account is erased, delete the player's photo files too (needs the server-side storage API)
- [ ] Server-side validation of every form, in addition to the database checks
- [x] Error messages that don't reveal whether a phone number is registered
- [x] WhatsApp OTP hook accepts only requests signed by Supabase, rejects replays, never logs codes or full numbers
- [x] Login redirects can only go to our own pages (no open redirects)
- [ ] After account erasure, delete the login from Supabase Auth (server-side admin call)

**Before the team uses it**
- [ ] Permanent WhatsApp system-user token, stored as a secret
- [x] Privacy notice page, and the consent step at first login
- [ ] Weekly database backup to a private location (the free Supabase plan has no automatic backups)
- [ ] Admin account protected with two-factor authentication
- [ ] Data breach plan: who to notify, and how quickly (DPDP requires notifying affected users and the Data Protection Board)

**Before going public (Pro)**
- [ ] Supabase Pro: daily backups and point-in-time recovery
- [ ] Independent security review
- [ ] Error monitoring that removes personal data from reports
- [ ] Formal privacy policy and terms

## 7. Account deletion (decided)

DPDP gives people the right to have their data erased. Deleting an account must not wipe out what a player owes a team, so:

- **Owes nothing in any team:** personal details are erased straight away. Name becomes "Former player", and phone, UPI ID, photo and the login link are removed. His past match amounts stay as anonymous entries, so team totals still add up. He's marked as having left every team.
- **Still owes money:** the request is recorded and waits. It completes automatically once his dues are paid and confirmed, or the captain **writes them off** with a reason.
- **A captain** must hand over captaincy before deleting his account.
- He can cancel a pending request.
- If a team owes **him** money (a refund), the app warns him before he deletes, because the refund is given up.
- After erasure, the app's server also deletes his login from Supabase Auth.
- Someone a captain added who never signed up can ask by email. The admin applies the same rules (`admin_request_deletion`).

**Write-offs** are kept as a record ("written off: left the company"). They clear the balance but **never count as a payment** for the Form. The written-off amount is a loss to the team: whoever paid upfront for that expense is still owed it.

Database functions: `request_account_deletion`, `cancel_account_deletion`, `write_off_dues`, `admin_request_deletion`. Tested in `supabase/tests/permissions_test.sql`.

## 8. Account safety: UPI ID, email and number changes (live 23 Nov 2026)

A change is confirmed by the **other** channel as well as the new one, so someone with only an unlocked phone (which also
has its WhatsApp) or only an inbox can't take an account or redirect money. Every rule is in the database, mostly in
triggers on Supabase's own `auth.users`, so it holds even when Supabase is called directly.

| Change | Needs | After |
|---|---|---|
| UPI ID (saved one changed or removed; re-adding after removing counts) | WhatsApp code or login in the last 10 min | Notice (WhatsApp + email), activity log (no IDs), "check before paying" on Pay for 48 h if he collects |
| Email added or changed | WhatsApp code in the last 10 min; the link (a change: links to old and new) | Trusted 7 days after verifying (Google: at once). A change: notices to both emails + number, other logins out, once per 7 days. A first email is not a change |
| Login number | Trusted email: a one-time link (server-made with `CRON_SECRET`; only a hash stored; the page needs a Confirm press because mail scanners open links), then a code to the new number within 15 min | Notices to old + new number and email, other logins out, old number held 7 days (no sign-up, no move onto it), once per 7 days, admin undo 7 days |

- The WhatsApp code sender (`/api/auth/send-sms`) refuses a number-change code unless that exact number's link was confirmed
  in the last 15 minutes, and refuses if it can't check (fails closed). The `auth.users` trigger refuses the change itself the same way.
- Which new numbers are allowed: `check_new_number()` (own, another account, an account waiting for deletion, a held number and
  CricSplit's own number are refused; an empty captain-added placeholder is removed; one with team records is blocked).
- Kept: email verified/trusted dates (`login_security`); change requests 30 days (token hash only); previous and new number/email
  encrypted 7 days for the undo (`contact_changes`), then wiped; held numbers as fingerprints 7 days; queued notices hold
  addresses only until sent.
- Tables `login_security`, `contact_change_requests`, `held_numbers`, `contact_changes`, `account_notices` have no access for
  players; only security-definer functions use them. Tested in `supabase/tests/permissions_test.sql` and `e2e/tests/16-*.spec.ts`, `17-*.spec.ts`.

## 9. Account safety, group 2: numbers, limits and logins (built on beta 26 Nov 2026)

Every rule is in the database (`20261126230000_account_safety.sql`); the website and the app only show it.

**Phone numbers.** Indian mobiles only: 10 digits starting 6, 7, 8 or 9 (`normalize_phone`, used by adding players,
editing numbers and number changes; `guard_signup` for new logins). Made-up numbers are refused (`junk_mobile`: all one
digit, one digit then nine the same, 1234567890 / 9876543210-style runs). Existing numbers are left as they are.

**Not on WhatsApp.** When Meta says a message can't reach a number (error 131026, straight away or later in a delivery
report to `/api/whatsapp/webhook`, which checks Meta's signature with `WHATSAPP_APP_SECRET`), an unregistered player is
flagged (`profiles.whatsapp_unreachable_at`). Only the team's captain/treasurer (and the admin) see "Not on WhatsApp";
team invites to that number stop. A login (a WhatsApp code got through) clears it.

**Adding players.** Per captain: 20 an hour and 30 a day (`rate_limits` `add_player`, `add_player_day`; re-adding a
removed player counts). 30 current players per team (`default_team_max()`, 50 until 20 Dec 2026; `teams.max_players`: the admin can change it per team). 3 numbers
he added that WhatsApp couldn't reach within 24 hours pause his adding until the oldest of those is a day old
(`adding_paused_until`). The admin is exempt.

**Deleting an account.** The number is held for 30 days (`held_numbers`: no sign-up, no number change onto it), and one
number can be deleted at most twice in 12 months (`number_deletions`, fingerprints only, kept 12 months). The admin can free a
deleted number sooner (`admin_free_number`, 1 Jan 2027, for testing; Admin → Players → Deleted): logged without the number, never a
banned number or one just changed away from, and its old record still comes back at the next sign-up. Dues still
have to be settled first, and a "Give up" still comes back (section 7).

**Logins.** Every new login (a row in `auth.sessions`) is recorded (`session_logins`: app or browser, the kind of
device) by a trigger that never blocks a login. Each login says what it is (`claim_session`: the website's middleware
every 5 minutes and on the login page, the app through `POST /api/v1/account/session`); the newest app login and the
newest browser login win, older ones of the same kind are ended. An ended login stops working at once: `me()` and
`is_admin()` check the token's session still exists (`session_live`). "Log out" on the website ends that browser only;
Profile, Your logins ends every other login and keeps this one (changed 27 Nov 2026). The button only shows when
there is another login, and says what it ends: "Log out the app", "Log out the other browser" or "Log out your other
logins" (a newer browser login already ends an older one by itself, but never the app's).
An ended login is cleared by `/auth/ended`, which also deletes the login cookies itself (Supabase's sign-out leaves
them when the login is already gone, which used to loop between the login page and `/auth/ended`).

**Login alerts.** Every new login on a new device (not the same browser details and network within a day, and not a
sign-up in its first 10 minutes) puts "New login: Chrome on Android" in the bell and queues an email
(`account_notices` kind `new_login`; sent at once after a normal login, otherwise by the daily run). No WhatsApp.

**Numbers unused for 6 months.** If a login's previous use (`login_security.last_active_at`, or its other logins) was
over 6 months ago and the account has a confirmed email, nothing works (`me()` is empty) until a 6-digit code sent to
that email is entered (`/email-check`; `email_checks` reason `dormant`). Codes: made by the database for the server
only (it holds the key), stored hashed, 10 minutes, 5 wrong tries, one a minute, 10 a day. A player who can't open the
email: the admin checks by other means and uses "Let in without email code" (logged).

**The admin.** Admin powers also need an email code for each new login (`email_checks` reason `admin`, per session);
re-confirming the 30-minute WhatsApp code from a login that's still open keeps it (`start_admin_reconfirm`), for 12 hours from
the emailed code at most. A fresh login always needs its own code, even on the same phone (25 Dec 2026). A token without a session id can
only be made with the project's own signing key (the test copies), so it counts as checked.

**Owner's steps (bill protection), not code:** see section S group 2 in `docs/NEXT-BUILDS.md`.

## 10. Warnings, holds and bans, group 3a (built on beta 27 Nov 2026)

Owner's decisions are in `docs/NEXT-BUILDS.md` section S, group 3. Every rule is in the database
(`20261127090000_account_standing.sql`); the website and the app only show it.

**Who decides.** Only the admin (`admin_warn`, `admin_hold`, `admin_ban`, `admin_lift`), always with a reason (5-200
characters, the usual text rules). Never on an admin account. Each step is a row in `account_actions` (who, when, why,
until), an `audit_log` entry, and an email (`account_notices`, email only; the website sends it at once, the daily run
catches the rest). A bell item too, except for a ban.

**Warning.** Nothing else changes.

**Hold (14 days, `profiles.suspended_until`).** `require_me()` refuses everything except paying and the bell
(`require_me_to_pay()`: `claim_payment`, notifications, announcements, history consent). `me_active()` is nobody while
held, so `is_captain`/`is_manager` (and the one direct captain check in `fix_unverified_player`) are false; a refused
"Only the captain…" says the hold message instead (`deny`). It ends by itself.

**Ban (`profiles.banned_at`).** `me()` is nobody; every `auth.sessions` row is deleted; `claim_session` says
`banned: true` (the website clears the login and shows the plain login page); the WhatsApp code sender refuses the number and the login
form says "This account has been banned from CricSplit, so it can't be used. To find out why or to appeal, email
hello@cricsplit.com." (`login_code_allowed` = `banned`, HTTP 403; owner's choice 27 Nov 2026, so a player with no
email still finds out; it does tell anyone who types that number that it's banned); the number is held with no end date
(`held_numbers`, until `infinity`) so it can't sign up or be moved onto another account, even after a deletion. Dues
stay on the team's books.

**Captains.** On a hold or ban, `hand_over_teams` makes the team's treasurer the captain (if he's in good standing);
with no treasurer the team shows "Team needs a captain" in Admin (attention list, team chip) and the admin picks one.
A held or banned player can't be made captain or treasurer (`guard_roles` trigger on `teams`).

**Flags (nothing happens by itself).** `standing_flags`: adding players paused, 3+ numbers he added not on WhatsApp in
7 days, 10+ login codes for his number today. Shown in Admin → Players → "Warned, held, banned or flagged".

**Kept.** `account_actions` rows are deleted after 12 months by the daily run (`cron_forget_account_actions`), except
while the player is banned.

## 11. Reports and money disputes, group 3b (built on beta 27 Nov 2026)

Every rule is in the database (`20261127120000_reports_and_disputes.sql`); wording in `shared/reports.ts`.

**Raising one (`raise_report`).** On a payment (his own, or any for the captain/treasurer), a match of his team, or an
active teammate (never himself). A reason from the list (checked by the table); "Something else" needs a note; notes
200 characters, the usual text rules. Money reasons on a payment or a match (`paid_not_counted`, `wrong_amount`,
`not_mine`, `did_not_play`, `wrong_share`) are a **dispute**; the rest are reports. One open report per thing per
player; 5 a day (`rate_limits` `report`); refused while on hold (`require_me`). He can take it back while it's open.

**Who sees what.** Reports about a player: only the admin. Disputes: the admin, plus the team's captain and treasurer
(`team_disputes`, with who raised it; a bell item when one is raised); they don't decide them. A dispute never changes an
amount; fixes go through adjustments.

**The admin (`admin_reports`, `admin_set_report`).** Open → Looking into it → Resolved / Dismissed, with a note (5-200
characters) the player gets in the bell and in Profile → Your reports. Open ones are in Needs attention. Resolved
reports about a player show as a flag on him in Admin → Players (nothing happens by itself).

**Kept.** Closed reports are deleted 12 months after closing by the daily run (`cron_forget_reports`).

## 12. Team join link (built on beta 19 Dec 2026)

- The link only lets someone **ask**. Nobody is in a team until its captain approves; a captain on hold can't approve.
- The code is 144 random bits, one live link per team, dead after 7 days, when switched off, or when the team closes. The tables
  can't be read directly; only the captain can get the link back.
- Logged-out visitors get the team's name and logo, for a live link only. A dead or wrong link shows nothing. Asking shows the
  player nothing more until he's in.
- The captain sees the asker's name, photo and masked number.
- Limits: 5 requests a day per person, 50 waiting per team, 7 days before asking again after a decline. Holds and bans are checked
  when asking and again when approving; so is the team's size (two approvals can't share the last place).
- The page isn't indexed, sends no referrer, and its code is stripped from error reports. Requests are deleted with the account,
  after 30 days unanswered, or 90 days after the answer.

## 13. Who's playing (built on beta 19 Dec 2026)

- Only current players of the team can see a question and its answers, checked by the database. A stranger, a former player, a wrong
  link and the switch being off all get the same `{"found": false}`. The tables can't be read directly.
- It shows names, photos and answers only: no phone numbers, UPI IDs, dues or Form.
- Only the captain asks, changes, calls off or answers for someone else (his answers are marked). Players change only their own, until
  the reply-by time (checked by the database's clock). Holds and bans apply.
- An answer never touches a match or money. A match is made only by the captain or treasurer, through `create_match`.
- Limits: 3 open questions per team, 10 a day per captain, 200 answers an hour per person.
- Admin switch `availability_open`, off by default; a missing row counts as off.
- Deleted 30 days after the match date (nightly), and a player's answers with his account.

## 14. Launch rules (built on beta 20 Dec 2026)

- **One team per person** (`one_team_only`, on; a missing row counts as on): trigger `guard_one_team` refuses making someone captain or
  treasurer of a second open team, however it's called, with a lock per person against two requests at once. Exempt: the admin's
  account, `admin_set_captain` and `admin_merge_players`. A refusal says that the person already runs another team, never which one.
- **Give up** (`give_up_open`, off; a missing row counts as off): `write_off_dues` refuses it while off.
- `runs_open_team()` is internal: players can't ask it about someone else.

## 15. Team requests (built on beta 20 Dec 2026, W30)

- `team_start_requests` has RLS and no policies: only functions touch it. The person sees his own latest request (`my_team_start`); the list
  and the answers are admin only (`is_admin`, the fresh login included). Numbers are masked there; the email is never shown.
- `guard_creation` lets an approved person past the closed `teams_open` switch once: the approval is marked used in the same transaction as
  the new team (two taps at once: the second finds it used). Holds (`require_me`), `can_create_teams` and `guard_one_team` still apply.
- Limits: one open request (a unique index), 3 in 7 days, never more players than the limit set in Admin (`default_team_max()`), an advisory lock per person against double taps.
- What's typed is cleaned like other text. City and the admin's note refuse links; the reason is one line (it goes into WhatsApp).
- Answers go out through `account_notices`, claimed only with the server key, so the admin's browser never gets the number or email.
- The audit log keeps the answer and the team's name, not who asked or the reason.
- **Telling the admin** (1 Jan 2027, `20270101170000_admin_request_alerts.sql`): a trigger queues `admin_team_request` for each admin; only our server can
  take it (`claim_admin_alerts`, server key), so the person asking never sees the admin's number or email. It carries the name, team, city and number of
  players, never the number or email of the person asking, and no way to answer without logging in to Admin. `claim_account_notices` leaves these
  out, so an older website can't lose one. Unanswered the next day, or the email failed: the daily run (`cron_remind_team_requests`) sends one
  list by email. Forgotten after 90 days, or when the person deletes his account.

**One email, one account** (same file). Supabase refuses the very same address twice (unique index on `auth.users`). `guard_one_email` on `auth.users` adds our
own rule when an email is asked for and again when its link is tapped: capitals ignored, and one Gmail inbox counts once (dots, `+something`,
googlemail.com; `email_key`). An unconfirmed email blocks nobody. The admin undo bypasses it, like the other guards. `email_in_use` says why an email
was refused: only within 10 minutes of a login code, 20 times an hour.

## 16. The match behind a dispute (built on beta 27 Dec 2026)

- `report_matches(team)` lists the same disputes as `team_disputes` (captain and treasurer only); `report_matches()` lists only the player's own
  reports. It adds the match (id, opponent, date, ground), only in teams the reader belongs to, and the day the payment was made. No names, no numbers.
- `payment_match_ids` is internal: players can't call it.

## 17. Functions open without a login (reviewed 27 Dec 2026)

- Supabase's advisor lists them as warnings; 23 is the expected number. 12 check the server key, or a login with the right role; 11 are meant to
  work before login (join link, statement check, announcements, switches). `permissions_test.sql` holds the exact list, so a new one can't slip in.
- Fixed (`20261227230000`): `log_account_notice` let a logged-out call write a line in the message log, because `x = me()` is null when
  logged out and `not null` skips an `if`. Rule: compare with `me()` through `coalesce(..., false)` or `is distinct from`, or start with `require_me()`.

## 18. The read rules, fast with thousands of teams (built on beta 28 Dec 2026, owner's GO)

- `20261228120000_faster_read_rules.sql`: the 11 "who can read what" rules (RLS, select only) ask once which teams the person is in
  (`my_team_ids`), which he runs (`my_managed_team_ids`, not while on hold) and whose rows he may see (`my_player_ids`), instead of asking per row.
  Nobody's access changed. The rules for adding and changing things are functions, as before.
- `read_rules_test.sql` keeps the plain rules word for word and compares both for every login the tests make (captain, treasurer, player, former,
  outsider, on hold, banned, admin, ended login): one row too many or too few fails the build. If the owner changes who may see something, change
  the rule and `test.plain_rows` together.
- Writing a new rule: put anything about the person in `(select ...)`, e.g. `team_id = any ((select public.my_team_ids())::uuid[])`.

## 19. The same payment used twice (built on beta 2 Jan 2027)

`20270102110000_payment_doubts.sql`. An exact copy of a screenshot, or a UTR another player already sent, is still refused. This adds warnings for what slipped past.

- **Who can ask:** `record_doubts` and `review_doubts` answer only the team's captain, treasurer or admin, and only about that team's payments. The
  answer holds the other payment's player, amount and date; never a UPI ID, number or UTR. `payment_doubts` is internal: no login can call it.
- **Who can write:** `proof_looks` and `note_proof` need the server key and work only for the person who uploaded the file, before it's attached to
  a payment. After that nobody can change what was found.
- **What's kept:** a grey copy of the screenshot, 96 by 192 points, too small to read, and the CricSplit code if the app read one. Both are in the file's row in
  `payment_proof_files` (no login can read it) and go when the screenshot is deleted. In the Privacy notice since 2 Jan 2027.
- **It never refuses:** two real receipts can look almost the same, and a cropped or edited copy isn't noticed. The captain's bank is the check.
- **The payer's first name and last initial** are in the UPI note, next to the CricSplit code: seen by whoever collects, both UPI apps and both banks.

**App logins (same day):** every login opens Home. A notification tapped before the login, or already opened, never opens again for the next person.
