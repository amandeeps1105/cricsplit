# CricSplit: next builds (briefs for fresh sessions)

Agreed 14 Nov 2026. The first live match moved to Saturday 21 Nov 2026.
One feature group per session. Each session: read `CLAUDE.md` first, rebuild the code map (`graphify update .`),
build on the `beta` branch only, run every check, push to `beta`, send the owner any new SQL file (run on **Beta** first),
then stop and report. Merge to `main` only when the owner says "ship it". Explain in plain English.

Order: **A → B → C → D before 21 Nov**, then E and F after the match.

---

## A. Stop "delete and come back" (about 4–5 h)

Problem: a captain writes off a player's dues, the player deletes his account (name, number, Form erased),
then signs up again with the same number as a brand-new player with a clean record.

Build:
1. **Two kinds of write-off.** Today `public.write_off_dues` (called from `src/lib/actions/teams.ts`) makes one kind.
   Add a choice: **Forgive** (team lets him off: does not count against Form, blocks nothing) and **Give up**
   (he won't pay: counts as unpaid forever for Form; remembered after deletion). **Forgive needs a reason** (decided).
   Keep existing write-offs as "Give up" (they already count as unpaid in `refresh_pay_grade`).
2. **Remember a deleted number for 12 months** (decided). On deletion (`try_complete_deletion`,
   `complete_pending_deletions`), store only: a keyed HMAC fingerprint of the phone number (secret in Supabase Vault,
   created by the migration like `cricsplit_upi_key`), the player's Form inputs needed to restore it, any
   "Give up" amounts and dates, and an expiry date. No name, teams or matches. A nightly cron job deletes expired rows.
3. **Same number signs up again within 12 months:** when the profile is linked at sign-up (trigger on `auth.users`
   in `20261107000000_init.sql` around line 319), bring back the old Form, and keep "Give up" amounts counting against it.
4. **Waiting period for "Give up" debts only: 6 months** (decided), or until settled. A number with a "Give up" debt
   from the last 6 months can't join CricSplit; the login/welcome screen says until when, and that settling it with the
   team lifts the block (the captain can then mark it settled). Honest deletions (no dues, or only forgiven ones) sign up
   again straight away.
5. **"New, no history yet"** label instead of the neutral "–" for players with no Form (GradeBadge and the places it shows).
6. **Privacy notice** (`src/app/privacy/page.tsx`): say what is kept after deletion, why (stop resetting a payment record),
   and for how long (12 months), in plain words. Same in the Delete account screen.
7. Tests: database tests for every rule above (including that the fingerprint can't be reversed without the key, and expiry),
   browser tests for Forgive vs Give up, the blocked sign-up message, and the restored Form.

## B. WhatsApp messages from CricSplit (about 1 day)

Meta approved all three Utility templates (English):
- `cricsplit_payment_approved`: body variables {{1}} player first name, {{2}} approver name, {{3}} amount in rupees,
  {{4}} team name, {{5}} balance left in rupees. Static button to `https://cricsplit.com/dashboard`.
- `cricsplit_dues_reminder`: {{1}} first name, {{2}} team name, {{3}} amount pending. Dynamic URL button
  `https://cricsplit.com/{{1}}`, suffix `teams/<team id>/pay`.
- `cricsplit_team_invite`: {{1}} player first name, {{2}} captain first name, {{3}} team name. Static button to
  `https://cricsplit.com/login`.

Sending code: reuse `src/lib/whatsapp.ts` (it already sends the login-code template with the same env vars).

Build:
1. **Payment approved:** after a captain/treasurer approves a payment, send it to the player. Never block or fail the approval
   if the message fails; log it.
2. **Team invite:** when the captain adds a player who isn't registered, send it automatically (the "Invite on WhatsApp"
   button stays as a fallback). Not again for the same player and team.
3. **Automatic reminders:** players who still owe 2 days and again 5 days after a match is finalized get a reminder
   (once per stage, never at night: send between 10:00 and 20:00 India time). Captain can switch automatic reminders off
   per team. Run daily (Vercel Cron on Hobby allows one run per day; or Supabase pg_cron calling a protected endpoint).
4. A record of every message sent (who, which template, when, result), visible to the admin; no message text with
   amounts beyond what the template shows.
5. Beta must send real messages only to numbers that exist in Beta (test players have made-up numbers: skip numbers
   starting 9190000000 in Beta).
6. Tests with a fake WhatsApp sender (never call Meta from tests).

Ask the owner before building: the reminder days (2 and 5 suggested), the send time window, and whether reminders
continue after day 5 (suggest: weekly, up to 3 more).

## C. Help people understand the app (about 1–1.5 days)

Build in this order:
1. **ⓘ tips** next to: Form, In Review, UTR, Collecting, oldest match first, write-off (Forgive / Give up), waived and
   reduced shares, Draft. Tap to open a two-line answer in place; keyboard and screen-reader friendly.
2. **"How CricSplit works" guide** growing out of `/help` (keep the FAQs): Players (what you owe and why, how to pay,
   UTR, Form) and Captains & Treasurers (create a match, add costs and split, finalize, approve payments, reminders,
   hand over money, write-offs). Each topic: one picture and 3 short steps.
3. **Pictures that update themselves:** a Playwright script on the e2e stack with made-up players takes the guide
   screenshots (phone size, light mode) and saves them to `public/guide/`; run it whenever screens change. Never real data.
4. **First-time welcome:** 3 short slides for a new player after the welcome step (what you owe, tap Pay and pick your
   UPI app, submit the UTR), skippable, shown once. A setup checklist on a captain's first team (add players, create a
   match, add costs, finalize) that ticks itself off.

## D. Admin panel Phase 2 (about 3–5 h)

1. Add or remove players in any team (admin), logged in Activity; removal keeps dues (as for captains).
2. Per-player switch "can't create teams" (enforced in the database like the app switches in `20261111170000_app_switches.sql`).
3. Sign-ups on/off switch: when off, new numbers can't create an account; existing players and captain-added players
   who log in for the first time still can. Enforced in the database.
4. Two-step check for the admin: opening `/admin` asks for a fresh WhatsApp code if the last one was more than 30 minutes ago
   (reuse `recently_signed_in` style checks).

## E. After the match: archives and match PDFs (Phase 2b, about 1–1.5 days)

Decided: matches archive automatically **14 days** after finalizing; **captains can archive early** once everyone has paid.
Archived matches can't be reopened; corrections become adjustments with a reason. Match PDF with a reference number and a
"check this statement" QR code, admin-only first, then a per-team switch (future Pro).
**Owner, 28 Dec 2026: the match PDF is kept for a Pro version.** Until then only the admin has it (in "•••" on a finalized match).
**Owner, 2 Jan 2027:** everyone else sees "Match PDF: Coming Soon" once a match is settled (everyone has paid): "•••" on the website, under the
costs in the app. When it opens to everyone, only on settled matches.
**New look, owner, 2 Jan 2027 ("The Scorecard"):** two pages in the website's Day colours, font and stadium. Page 1: who has paid (NOT PAID and
₹ LEFT in red, PAID and PAID BACK in green, ₹ TO GET and WAIVED in gold, COLLECTOR), with dates. Page 2: "Every Player's Split", how each cost was split,
and who gets the money. Never pastel labels, cards, icons, charts or initials. 30 players or many costs can take a third page.

Adjustments after a match is locked (talked through 14 Nov):
- A locked match can't be edited, but an adjustment can be added **any time** (not while the team is closed): an extra cost
  (forgotten balls/kit) or a refund (ground refund). Its own line on the match with a reason, who added it and when.
  Never a backdated "new match".
- Extra cost: owed now, shown as its own line (e.g. "9 Nov: Balls ₹50"); cleared first by the next payment (oldest first);
  waived players don't share it; only selected players if the captain picks them; whoever paid gets it back; removed
  players still owe; deleted accounts → write-off. Reminders start from when it counts. **Form: adjustments never affect
  it** (owner, 15 Nov): extra costs are owed and reminded but not scored; refunds and corrections change no Form either
  (a late mark caused only by a wrong amount is still removed).
- Refund: lowers what's owed; if already paid → a credit that comes off the next dues automatically; written-off dues are reduced first; the captain/treasurer is shown holding the refunded money.
- Mistakes: adjustments are never deleted. "This was a mistake" adds a linked opposite correction with a reason (both lines
  visible, wrong one crossed out); corrections that only reduce go through at once; late marks caused only by the wrong
  amount are removed from Form.
- Big extra costs (decided 15 Nov, replaces "wait for admin approval": the admin can't know what happened at the
  ground). "Big" = more than the match's original total. Two checks, no admin step:
  1. Typo check: before saving, the captain sees "Each of N players will pay ₹X more. That's more than the whole match
     cost (₹Y). Is this right?" and confirms or fixes it.
  2. 48-hour question window: players see it at once as "Pending, counts from <date>" with the reason (and get the
     WhatsApp message, its Change line saying it counts from that date unless questioned). Any player who shares it can
     tap "Question this" with a reason: it pauses and the captain is told; he corrects it or explains, and the player can
     withdraw the question. Unquestioned after 48 hours → normal dues; reminders start then (adjustments don't affect Form).
     Still disputed → it goes to the admin as a dispute (section F), with both sides written down.
  Small extra costs (up to the original total) count at once, as before. Later options: an optional bill photo; the
  treasurer's approval where captain and treasurer are different people.
- Decided (owner, 14 Nov): a credit comes off the player's next dues automatically (captain "pay it back" is for the next
  release); **only the captain** can add adjustments; a reason is always required and players see it; an extra cost bigger
  than the match's original total gets the typo check and the 48-hour question window above; players get a WhatsApp message when their amount changes
  (template `cricsplit_amount_changed`, Utility, English, submitted 14 Nov, approved by Meta 15 Nov; Meta allowed only 5 values). Body:
  "Hi {{1}}, your captain updated a match. / Match: {{2}} / Change: {{3}} / Your share changed by {{4}}. You now owe ₹{{5}}
  in total to your team. / Open CricSplit to see the details." Values: first name; "Team: 9 Nov vs Opponent"; the reason;
  "+₹50" or "−₹50"; total owed to the team (e.g. "450", "0"). Button "See Details" → https://cricsplit.com/{{1}} with
  `matches/<id>`.
- Later, not now (owner, 14 Nov): extra charges on matches older than ~3 months get an extra check (first idea: admin
  approval; with the 15 Nov approach, probably the 48-hour question window whatever the size; decide when built).

## F. After the match: Phase 3 (about 1.5–2 days)

Reports (a player flags a problem with a payment or match), money disputes (raised, reviewed by the admin, resolved with a
note), suspensions and appeals (a suspension never wipes dues), and a privacy notice update.

## G. Account safety: UPI ID, number and email changes (about 2–2.5 days, owner agreed 23 Nov 2026)

**Status (23 Nov 2026): G1–G5 built, tested on `beta` and shipped to Live.** Decisions made while building: removing a saved UPI ID also
needs the code, and adding one again after removing it counts as a change; case-only UPI changes don't count; adding a
FIRST email isn't a "change" (no weekly limit, nobody logged out); the number-change email link opens a page with a
Confirm button (mail scanners open links by themselves); a login that asked for a code but never finished is cleared so
it can't block a change; tabs whose login was ended elsewhere go to the login page (`/auth/ended`). The server key for
the email link is `CRON_SECRET`. Migrations: `20261123120000`, `20261123150000`, `20261123170000`, `20261123180000`.

Principle: a change is confirmed by the **other** channel as well as the new one, so someone holding only an unlocked
phone (which also has its WhatsApp), or only an inbox, can't take an account or redirect money. Every rule is enforced on
the server (database, or our WhatsApp code sender), not only on the screens. Build in this order: G1, then G2–G4, then G5.

**G1. UPI ID (first: the only case where team money can go to the wrong person)**
- Changing a saved UPI ID needs a fresh WhatsApp code to the current number (reuse `ConfirmItsYou`; the database checks
  the code is under 10 minutes old, like delete-account). Adding the first UPI ID doesn't.
- After a change: WhatsApp and email notice to the player (G4 template). Audit log entry.
- Pay screen: "UPI ID changed recently, check with your treasurer before paying" for 48 hours after a collector's change.

**G2. Email**
- States: none / entered but not verified / verified. Verified by Google, or by link before G ships, counts as trusted
  (decided). A new email added from now on needs a WhatsApp code to the current number, and becomes usable for a number
  change only **7 days** after it's verified (a thief with the phone also has its WhatsApp; 7 days lets the owner get a
  duplicate SIM, log in and remove it). Record `email_trusted_at` in our own table.
- Changing an email: links to the old and new addresses (already live) **plus** a WhatsApp code to the current number.
- "Cancel change" button for a pending email. Lost the old inbox: email hello@, the admin checks and fixes it.

**G3. Number change**
- Needs a trusted, verified email (G2): a link to it plus the WhatsApp code to the new number. No email: "Add & verify
  your email first"; unverified: "Confirm your email first" (resend / cancel). Doesn't need the old number, so a lost
  SIM is fine.
- Guard: `src/app/api/auth/send-sms/route.ts` refuses to send a `phone_change` code unless the email link for that
  exact new number was tapped in the last 15 minutes (a `contact_change_requests` row: user, kind, target, token hash,
  confirmed_at, expires_at). No code, no change, even through Supabase's API directly.
- The new number:

  | Case | Result |
  |---|---|
  | Same as current | Refused |
  | Another active account, or one waiting to be deleted | Refused: "This number can't be used" (never says whose) |
  | Captain-added, never logged in, no matches or money | Allowed; the empty placeholder is removed (he joins no teams) |
  | Captain-added with matches or dues | Blocked: "This number has team records. Contact us." Admin checks and merges (`merge_profiles`) |
  | Deleted account, owed nothing, within 12 months | Allowed; old history **not** pulled in (recycled SIMs). Restore on request via the admin |
  | Deleted after a **Give up**, within 12 months | Allowed; the old Form and the 6-month hold carry over |
  | Deleted over 12 months ago | Allowed, fresh |
  | CricSplit's own WhatsApp number | Refused |
  | Two people claiming the same new number | First to confirm wins; the second gets "can't be used" |
- Fix the current bug: `handle_auth_user` leaves the **profile** on the old number when the new one belongs to a
  captain-added profile and the current profile has history. The profile must always follow the login number.
- The person: deletion pending, must cancel it first; on hold, allowed (hold stays); owes money, allowed (dues stay).
- **Sign-up rule changed (decided 23 Nov, replaces A.3 for clean deletions):** a new account on a former number only
  gets the old record back automatically after a **Give up**; a clean delete's history is restored only by the admin on
  request. Same rule as number changes.

**G4. After any number or email change**
- Notices to old **and** new, by WhatsApp and email: "Your CricSplit login number/email was changed on <date>. Not you?
  Email hello@cricsplit.com." WhatsApp needs one new Utility template (owner submits); email by Resend API
  (`RESEND_API_KEY` in Vercel, owner adds it), plus Supabase's own security notification emails switched on.
- Sign out every other session. One change of each kind per 7 days. The old number is held for 7 days (no sign-up,
  no change onto it). Admin **undo** within 7 days, after a check, logged in Activity.

**G5. Privacy, tests, guide**
- Privacy notice: the 7-day holds, notices, and what carries over after a Give up. Help: "How do I change my number?"
- Database tests for every row of the G3 table, the 15-minute guard, the 7-day rules and the UPI check; browser tests
  for each screen state; a test that the WhatsApp sender refuses an unconfirmed `phone_change`.
- Owner tasks: submit the Meta template; create a Resend API key (sending only) and add it to Vercel; switch on
  Supabase security notifications (Beta and Live); run the migration on Beta, then Live.

## H. Notifications: the bell, and WhatsApp only when it matters (about 1.5–2 days, owner agreed 23 Nov 2026)

**Status (23 Nov 2026): H1–H4 built and tested on `beta`, not shipped to Live yet.** Migration `20261123200000`.
Decisions made while building: bell items are written by triggers on the tables themselves (payments, matches,
team_members, teams, match_adjustments, adjustment_questions, account_notices), so every path that changes them is covered;
waived/reduced fees are told once, when the match is finalized (not on every draft edit); "Your payment is In Review"
is never sent, because only the player himself submits it (no item for your own action); account-change items go to the
player even when he made the change (security notice); only registered players get items; a dues-reminder item is
written once per stage when the reminder is logged; `payments.reject_kind` records not_received / never_arrived /
mistake, and only the first two send `cricsplit_payment_not_received`; the old Home-only announcements bell is replaced
by the header bell, and announcements are listed on the Notifications screen.
Owner feedback (23 Nov, built): the bell always shows a number, never a dot (an announcement this phone hasn't seen adds
1; opening Notifications clears it); the count also refreshes once a minute while the app is open; the list is split
into "New" (tinted, bold, red dot) and "Earlier" (read: faded, grey icon).

Before this, there was no in-app notification centre and no push; players see a recent-activity list (`my_activity`) only when
they open the app, and get WhatsApp for some events. Owner's rules (23 Nov 2026):
- **WhatsApp only for high-priority events.** More messages would irritate players.
- **Everything else goes to a bell in the app.**
- **Every event that has a WhatsApp message also gets a bell item** (login codes excepted).
- **Push notifications later**, with the Play Store / App Store apps: they push the same bell items (see MOBILE-PLAN.md).
  No web push now.

**H1. The bell**
- Table `notifications` (id, player_id, kind, team_id, match_id, payment_id, title, body, link, created_at, read_at).
  RLS: a player reads only his own rows. Written only by database functions/triggers in the **same transaction** as the
  event, so the bell never misses one even if WhatsApp fails. `mark_notifications_read(ids or all)`.
- Bell icon in the header on every signed-in screen with an unread count (9+ cap); a list screen, newest first; tap opens
  `link` and marks it read; "Mark all read". Count refreshes on tab change and when the app comes back to the
  foreground (no realtime needed).
- No item for something you did yourself. Nothing private in the text (no phone numbers, UPI IDs, other players' totals).
  Kept 90 days (nightly cron deletes older rows).
- Plain text built by the database from cleaned names (`clean_name`/`clean_line`); no links in text.

**H2. Events**

| Event | Who gets it | Bell | WhatsApp |
|---|---|:-:|---|
| Added to a team | the player (registered) | ✅ | only the existing invite, for never-logged-in players |
| Match finalized: your share ₹X | each player with a share > ₹0 | ✅ | no (reminders from day 2 already) |
| Dues reminder (day 2, day 5, weekly) | player who still owes | ✅ | ✅ existing `cricsplit_dues_reminder` |
| Your payment is In Review | the player | ✅ | no |
| Payment waiting for your approval | treasurer (or captain if none) | ✅ | no |
| Payment approved | the player | ✅ | ✅ existing `cricsplit_payment_approved` |
| **Payment not received** | the player | ✅ | ✅ **new** `cricsplit_payment_not_received` (H3) |
| Approved payment reversed ("money never arrived") | the player | ✅ | ✅ same new template |
| Undo of a Not received / reversal | the player | ✅ | no |
| Cash or reimbursement recorded for you | the player | ✅ | no |
| Waived / reduced fee on your share | the player | ✅ | no |
| Amount changed on a locked match (adjustment) | each player affected | ✅ | ✅ existing `cricsplit_amount_changed` |
| A player questioned an extra cost / the captain answered | captain / that player | ✅ | no |
| Write-off recorded for you (Forgive / Give up) | the player | ✅ | no |
| Made treasurer or captain; treasurer removed | that player | ✅ | no |
| Removed from a team | the player | ✅ | no |
| Number, email or UPI ID changed | the player | ✅ | ✅ existing `cricsplit_account_changed` (+ email) |
| Team closed or reopened | team members | ✅ | no |

**H3. New WhatsApp template: approved by Meta 23 Nov 2026**
- Name `cricsplit_payment_not_received`, category **Utility**, language English, no header, no footer.
- Body:
  > Hi {{1}}, your payment of ₹{{2}} to {{3}} was marked as not received by {{4}}.
  >
  > Reason: {{5}}
  >
  > This amount is still due. If you did pay, share your UPI reference (UTR) with your treasurer, or pay again in CricSplit.
- Values: player first name; amount in rupees (e.g. "800"); team name; first name of who marked it; the reason given.
- Button: URL, text "Open CricSplit", dynamic → `https://cricsplit.com/{{1}}`, value `teams/<team id>/pay`
  (Meta's sample box needed the full URL: `https://cricsplit.com/teams/123/pay`).
- Sample values for Meta: Rahul / 800 / Sky Hawks / Amandeep / Not in my bank statement.
- Sent for "Not received" and for reversing an approved payment as "the money never arrived"; **not** for reversals
  marked "my mistake". Never block or fail the action if the message fails; log it in `message_log`.

**H4. Tests and privacy**
- Database tests: each event writes exactly one bell row to the right people, never to the person who acted; RLS stops
  reading other players' rows; 90-day cleanup. Browser tests: badge count, list, tap-through, mark all read.
- Tests with the fake WhatsApp sender for the new template (never call Meta from tests).
- Privacy notice: in-app notifications (what's stored, 90 days) and the new WhatsApp message in the list of messages we send.

---

## M1. Mobile app, part 1: backend prep, Expo setup and login (about 3–4 days, owner agreed 23 Nov 2026)

**Status (23 Nov 2026): M1a–M1d built on `beta`** (app in `mobile/`, how to build: `docs/MOBILE-APP.md`). Decisions made
while building: the font is Urbanist (the website's font now, not Plus Jakarta Sans); link schemes `cricsplit://` (Live) and
`cricsplitbeta://` (Beta) so both apps can sit side by side; `app_config` also has `update_url` (the button's link).
Expo project `cricsplit` (owner `cricsplits-team`) linked. **Done 23 Nov 2026:** first preview build installed on the owner's
OnePlus; login, Welcome (new test number), Home, log out and back in, and reopening the app all checked by the owner.

The first of several mobile-app sessions. The whole plan (approach, store accounts, later slices) is in the project doc
**CricSplit-MOBILE-PLAN.md**: read it first. Decisions that apply to every mobile session:
- **Expo / React Native, one app for Android and iPhone.** TypeScript, Expo Router, the latest stable Expo SDK.
- **The app is a second client of the same backend.** Same Supabase projects (Beta and Live), same rules in the database,
  same WhatsApp login. No business rule is written twice: the database stays the judge, and the money maths is shared code.
- **Everything in the web app will be in the mobile app** (built slice by slice; admin last). WhatsApp only for
  high-priority messages, the bell for the rest; push notifications come later and push the same bell items.
- **Package names:** `com.cricsplit.app` (Live) and `com.cricsplit.app.beta` (Beta). Never change them.
- **No Play or Apple account yet** (the Play organisation account waits for the D-U-N-S number). Android testing uses
  installable builds from EAS (internal distribution), installed straight onto the owner's OnePlus Nord CE3 Lite and
  teammates' phones. iPhone testing waits for the Apple account; until then, iPhone is only checked in Expo Go.
- **The owner's PC is Windows with 8 GB RAM: no Android emulator.** He tests on his phone; builds run in the cloud (EAS).
- Work on `beta` as always. The web app must keep passing every check; nothing in this session may change how
  cricsplit.com behaves.
- **Shipping (owner, 23 Nov 2026):** same rhythm as the website. Each slice is built and tested on `beta` (website parts on
  beta.cricsplit.com, the app as a CricSplit Beta build on the phone), then "ship it" merges to `main` like any website
  feature, with that slice's SQL run on Live first. The app itself stays Beta-only (preview builds) until it's complete
  and the Play account exists; only then is the Live app (`com.cricsplit.app`) built for the stores.
- **Phone builds (owner, 24 Nov 2026):** EAS free-plan builds are too slow to make one per slice. Build slices 3–7 one
  after another with no phone build in between; each slice's website parts and SQL still go Beta → "ship it" → Live as
  usual. Claude checks each new screen against the website by rendering the app's screens in a browser
  (react-native-web) next to the website screenshot, and sends the owner the side-by-side pictures. One preview
  build at the end, when every slice is done, for the full phone check.

### Repo layout (decided for this session)
- The web app **stays where it is** (repo root, deployed by Vercel unchanged). Moving it into `apps/web` (as first sketched
  in MOBILE-PLAN.md) is deferred: it would touch Vercel, CI and every import for no gain yet.
- New `mobile/`: the Expo app, its own `package.json` and lockfile.
- New `shared/`: plain TypeScript with no React, Next or Node imports. Move into it: `src/lib/money/split.ts`,
  `src/lib/money/payScore.ts`, `src/lib/money/balance.ts` (and their tests), `src/lib/phone.ts`, the parts of
  `src/lib/format.ts` and `src/lib/profile.ts` (`UPI_PATTERN`) that both apps need, and `src/config/app.ts` values both use.
  The web app imports them through a `@shared/*` path alias; the mobile app through Metro `watchFolders` and the same alias.
  Existing web imports keep working (re-export from the old paths if that keeps the change small).
- The shared tests run in the web checks (`npx vitest run`) and in the mobile checks.

### M1a. Backend prep (web repo, on `beta`)
1. **API inventory**: write `docs/MOBILE-API.md` listing every server action (`src/lib/actions/*`, `src/app/**/actions.ts`)
   and every page data loader, and for each: the database functions/tables it uses, and anything that must run on the
   server (today: the WhatsApp and email sends in `src/lib/notify.ts`, `src/lib/account-notice.ts`, `src/lib/email.ts`,
   the reminders runner, Sentry). Mark each **direct** (the app can call the database function itself, with the player's
   login) or **server** (needs an `/api/v1` route). This is the map every later mobile slice follows.
2. **Shared server logic**: for the "server" ones, move each action's body into `src/lib/server/<area>.ts` as a function
   that takes a Supabase client. The server action and the new API route both call it, so the rules and messages are
   identical. Do this only for what slice 1 needs now, plus the pattern; later slices move the rest.
3. **`/api/v1` routes**: `Authorization: Bearer <access token>` from the app's Supabase login. Build a Supabase client from
   that token (never the service key), confirm the user with `getClaims`, reject anything else with 401. JSON in and out,
   the same friendly error texts as the web. Header `X-CricSplit-App: <version> (<platform>)` recorded for logs. The
   middleware runs on `/api` too (it only skips `api/auth/send-sms` and `api/cron`) and would send a cookie-less request to
   `/login`: add `api/v1` to its matcher exclusions. Rate limits stay in the database.
4. **Minimum app version**: table `app_config` (one row per platform: `min_supported_version`, `latest_version`,
   `update_message`), readable by anyone (even logged out), writable only by the admin (a database function, logged in
   Activity). Admin page: a small "Mobile app versions" card. This is how an old app is asked to update.
5. Migration rules as usual: new function names in `supabase/dev/_reset_head.sql`, rebuild `build_reset.sh` and
   `supabase/beta/build.sh`, database tests for `app_config` (anyone reads, only admin writes). Send the owner the SQL
   file (Beta first, then Live).

### M1b. Expo setup (`mobile/`)
- Expo Router, TypeScript strict, ESLint. `app.config.ts` with two variants from `APP_VARIANT`: **beta**
  (`com.cricsplit.app.beta`, name "CricSplit Beta", Beta Supabase URL/key, the gold "Beta: test data only" strip on every
  screen) and **live** (`com.cricsplit.app`, "CricSplit", Live Supabase). Only the public URL and anon/publishable key go
  in the app; never a secret.
- `eas.json` profiles: `development` (dev client, Beta), `preview` (installable APK, internal distribution, Beta),
  `production` (later, Play/App Store, Live). EAS manages the Android signing key; record in `docs/MOBILE-API.md` that the
  key's SHA-256 must later be added to `assetlinks.json` and the WhatsApp one-tap template alongside Play's own key.
- Supabase JS with `auth.storage` kept safely on the phone: the Supabase React Native pattern (session encrypted with a
  key held in `expo-secure-store`), `autoRefreshToken` started and stopped with the app's foreground/background state,
  `detectSessionInUrl: false`. A login lasts until the player logs out, as on the web.
- Look and feel: a theme file built from the colour tokens in `src/app/globals.css` (light and dark, following the phone's
  setting), Plus Jakarta Sans via `expo-font`, the CricSplit logo and splash. Large touch targets, works with large
  phone font sizes and TalkBack.
- Sentry for React Native with the same project, tagged `mobile-beta` / `mobile-live`, no personal data in events.
- On start, read `app_config`: below `min_supported_version` → a full-screen "Please update CricSplit" with a button
  (Play link later; for now the latest APK link), and nothing else works.

### M1c. Slice 1 screens: login to an empty Home (Beta)
Same rules and wording as the web; the database is the judge.
1. **Login**: mobile number (10 digits assumes +91, `toE164` from `shared/`), "Send code" → `signInWithOtp({ phone })`
   (the existing Supabase hook sends the WhatsApp code, nothing new server-side). Code screen: "Enter the code sent to
   +91 …", the note that it comes on WhatsApp from CricSplit's number, 6-digit input with the phone's one-time-code
   autofill hints, resend timer, "Change number". Same error texts as `src/app/login/LoginForm.tsx` (too many attempts,
   sign-ups paused via `signups_open`, number on a 7-day hold). Links to the Terms and Privacy notice open in the
   phone's browser. No Google sign-in in this slice (it needs the final signing keys; later slice).
2. **After login, the same gates as the web** (`src/middleware.ts`, `src/app/dashboard/page.tsx`): on hold (`my_hold`)
   → an on-hold screen with the same text as `/on-hold`; consent not given yet (`history_consent_at`) → Welcome.
3. **Welcome**: name, UPI ID (optional, `UPI_PATTERN` from `shared/`), the consent line, then `update_my_profile` and
   `accept_history_visibility` (both direct; same checks and messages as `src/app/welcome/actions.ts`).
4. **Home (placeholder)**: "Hi <first name>", Form badge, "More of CricSplit is coming to the app; use cricsplit.com for
   everything else" with a button that opens the website. Log out. (Real Home, teams and the bell are slice 2.)
5. **Deep links** reserved but not wired yet: scheme `cricsplit://`; App Links for `https://cricsplit.com/...` come with
   the Play account.

### M1d. Tests and checks
- Web: every existing check still passes (typecheck, lint, vitest, `db:test`, Playwright). New API route tests (401
  without a token, works with a real Beta-shaped login on the e2e stack).
- Shared: the money and phone tests run from `shared/`.
- Mobile: `npx tsc --noEmit`, lint, unit tests (jest-expo) for the login form states and the gate logic. Maestro flows
  in `mobile/maestro/` for login → welcome → home and login → on-hold, using Beta test numbers (`919000000011`–`…20`,
  code `123456`, see `docs/ENVIRONMENTS.md`). The owner runs Maestro on his phone; CI runs the rest.
- CI (GitHub Actions): a mobile job (typecheck, lint, unit tests). EAS builds are started by hand (`eas build --profile
  preview --platform android`) so they don't use the free build allowance on every push.

### Owner tasks (before or during the session)
1. Create a free Expo account at expo.dev (use hello@cricsplit.com) and tell the session the account name. Never paste
   tokens or passwords into the chat: if CI needs `EXPO_TOKEN`, add it yourself under GitHub → Settings → Secrets.
2. Run the `app_config` migration on Beta (later on Live, when the app goes to the store).
3. On the OnePlus: allow installing apps from your browser when the APK link asks, install "CricSplit Beta", and try
   login with your own number and with a test number.

### Out of scope for M1 (later slices, in this order)
Slice 2: Home, Teams, the bell, Profile. Slice 3: Matches and costs. Slice 4: Pay and Payments. Slice 5: write-offs,
adjustments, questions, history. Slice 6: reports/disputes (section F, once built on the web), Help, Delete account,
Google sign-in. Slice 7: Admin. Then: WhatsApp one-tap autofill, App Links, push notifications, store builds.

### Done when
The owner installs "CricSplit Beta" on his phone from an EAS link, logs in with a WhatsApp code, completes Welcome as a new
test player, sees the placeholder Home with his Form, logs out and back in, and is still logged in after closing the app
for a day. `docs/MOBILE-API.md` lists every action as direct or server. cricsplit.com is unchanged.

## M2. Mobile app, slice 2: Home, Teams, the bell, Profile (about 3–4 days, owner asked 23 Nov 2026)

**Status (23 Nov 2026): built on `beta`; waiting for the owner's phone check (a new preview build).** Decisions made
while building: the app version is 0.2.0; profile photos come from the photo library only (no camera permission);
the Payments shortcut and History open the website; the Save button stays off while a UPI change still needs its code.

**Design pass (24 Nov 2026, app 0.3.0):** the owner found the first build plain and asked for the website's exact look.
Every screen now uses `mobile/src/components/pavilion.tsx`, a port of the website's Pavilion kit: the sky image and
the obsidian card (glow and ball seam rendered from the website's own CSS), Urbanist plus IBM Plex Mono labels and the
₹ font, the website's icons (`icons.tsx`, generated from `src/components/icons.tsx`), the floating tab bar with the
round + button, shortcuts, Matches/Dues/Squad tabs on a team, and Auto/Light/Dark under Profile > Appearance (saved on
the phone). The old `kit.tsx`/`ui.tsx` and the Ionicons font are gone. **Rule for every later slice:** build each screen
from the website's screenshot and its component code, with pavilion parts only; no stock or "plain" app styling.

Builds on M1 (read its decisions above). Same rules and words as the website; the database stays the judge. Built on
`beta`, tested in a CricSplit Beta build on the owner's phone, then shipped like a website feature.

**In the app**
1. **Tab bar**: Home, Teams, Profile (Payments joins in slice 4). The bell sits in the Home and Teams headers.
2. **Home** (like `src/app/dashboard/page.tsx`): greeting, Form badge and avatar; the dark card (what you owe, the split
   across teams, % settled, In Review note, team money you hold or are owed); the announcement (closing it is kept on
   the phone); "Payments In Review" and "Extra cost questioned" cards for captains/treasurers; next/last match; Activity
   (`my_activity`); My teams. Things later slices bring to the app (Pay, approving, a match) open the website for now.
3. **Teams**: the list (featured team, team cards, closed teams), **New team** (`create_team`, only when
   `getCreationAccess` allows), and a **team screen**: the dark card (still to collect + % collected for
   captains/treasurers; your balance otherwise), Matches (read-only list; tapping opens the match on the website),
   Dues for captains/treasurers with "Remind on WhatsApp" (wa.me, same text as the website), and the squad.
4. **Team profile / squad** (like `src/app/teams/[id]/players/page.tsx`): players with their chips (role, registered or
   not, player types, Form, "holds team money", deletion requested, not-received count); former players. Captain:
   **Add a player** (server: `POST /api/v1/teams/players`, which also sends the WhatsApp invite like the website),
   Invite on WhatsApp, Make / remove treasurer, "I'll handle the money myself", Make captain, Remove from team, rename,
   close / reopen / delete. Captains and treasurers: the automatic reminders switch. **Write-offs stay on the website**
   until slice 5 (a link there). Team logo shows; changing it stays on the website for now.
5. **The bell**: count (`my_bell_status`, unread + 1 for an announcement this phone hasn't seen; 9+ cap), refreshed when
   the app comes to the front, on pull-to-refresh and once a minute while open. **Notifications** screen: New / Earlier /
   From CricSplit, Mark all read; tapping marks it read (`open_notification`) and opens the app screen for Home, a team,
   a team's squad, Profile or Notifications, otherwise the page on the website.
6. **Profile**: photo (pick, crop square, shrink, upload to the `avatars` bucket, `set_my_avatar`; remove), name, player
   types, UPI ID (changing or removing a saved one asks for a fresh WhatsApp code first, as on the website; the database
   checks it), saved through `POST /api/v1/profile` so the change notices go out; the Form card (grade, label, matches,
   on time, usual pay time, streak) and "What Form means"; login number (own) and email (read-only, changes on the
   website); Help, Support email, Privacy, Terms, Delete account (website); Log out.

**Shared code**: the money positions (what you owe / hold / are owed per team; collector), roles, creation access,
WhatsApp reminder and invite texts and payment method labels move to `shared/`, and the website uses them too.

**Data**: TanStack Query for screen data (refetch when the app returns to the front; pull-to-refresh everywhere; a change
refreshes the screens it affects). No offline cache yet.

**Tests**: unit tests for the shared positions and texts (run by both apps), the bell link mapping, and screen tests for
Home, a team, the squad's captain actions and Profile's UPI code step; API route tests (401, add player, invite sent
once); Maestro: login → Home → a team → squad → Profile → Notifications.

**Done when** the owner, on his phone: sees Home matching the website's numbers for his Beta account, opens a team and
its squad, adds a test player (the invite shows in Admin → Messages as skipped for a test number), makes and removes a
treasurer, toggles reminders, opens Notifications from the bell and taps an item, changes his name and photo, and
changing his UPI ID asks for a WhatsApp code first.

---

## M3. Mobile app, slice 3: matches and costs (owner asked 24 Nov 2026)

**Status (24 Nov 2026): built on `beta`; no phone build until every slice is done (see M1 "Phone builds").** Checked
against the website with the browser preview (`mobile/preview/`): new match, match (draft, finalized, as a player),
edit match, add and edit a cost all match the website screen for screen.

**In the app** (same rules and words as the website; the database judges every change, all "direct" calls):
1. **The round "+"** (`/new`): only for captains and treasurers, as on the website; one team → straight to New match,
   more → "Which team played?". Matches paused by the admin → the same "paused" card.
2. **New match** (`/team/<id>/match/new`): opponent, date (the phone's calendar), ground, who played ("Same as last
   match", Select all). `create_match`, then straight to the match.
3. **Match** (`/match/<id>`): the fixture on the sky, the dark card (match cost or your share, "How we got ₹…" for
   players, the cost bar for captains), costs, "Who owes what" with Paid / Not paid / In Review, waive a fee with a
   reason (`set_participant_waiver`), Finalize after a yes (`finalize_match`), Delete a draft, Reopen and Archive now
   (`reopen_match`, `archive_match`), Remind unpaid and Share dues on WhatsApp (the website's texts, `shared/share.ts`),
   Pay (opens the website's Pay until slice 4). Adjustments show as a list; adding, questioning and answering them
   still open the website (slice 5). The admin's match PDF stays on the website (slice 7).
4. **Edit match** and **Add / Edit a cost**: the number pad (or the phone keyboard), category tiles, who paid, Everyone /
   Some players / One player, reduce / waive / charge anyway per player with the live split preview (`shared/money/split`
   `allocate`, the database's rules), Delete a cost. `update_match` + `set_participants`, `save_expense`, `delete_expense`.
5. Matches open in the app from Home (next match, Activity, "Extra cost questioned"), the team page and the bell.

**Shared with the website:** `shared/match-view.ts` (totals, each player's share, "How we got", split labels, the
pad's typing rules, "₹… each"), used by `src/app/matches/[id]/page.tsx` and `ExpenseEditor.tsx` too.

**Also in this slice (from the side-by-side check of slice 2):** the tab bar now shows on team, squad, match and
Notifications screens as on the website (forms hide it); the team logo can be added, changed or removed in the app
(`team-logos` storage + `set_team_logo`); a link the app is opened with (a notification) is no longer lost while
it starts up.

## M4. Mobile app, slice 4: Pay and Payments (owner asked 24 Nov 2026)

**Status (24 Nov 2026): built on `beta`; no SQL; no phone build until every slice is done.** Checked against the website
with the browser preview: the Payments tab (player and captain), Pay your dues (player and collector) and a team's
Payments match the website screen for screen.

**In the app** (the website's words and rules; the database judges every change):
1. **Payments tab** (now a real tab): what's left to pay with a "Pay <team>" button per team, the teams you collect for
   with their In Review count, your last payments.
2. **Pay your dues** (`/team/<id>/pay`): left to pay, who to pay, Full / Part of it, the collector's masked UPI ID,
   one button per UPI app (Android opens that exact app, so the phone's default UPI app can't take over; iPhone uses
   each app's link; the last app is remembered; "didn't open?" if it isn't installed), Copy UPI ID without showing it,
   the 48-hour "UPI ID changed recently" warning, How did you pay + the 12-digit UTR, **slide to submit**
   (`claim_payment`), the "Sent for review" receipt and "Let them know" on WhatsApp. Team money held by a former
   treasurer: hand it over by UPI and pay players back.
3. **A team's Payments** (`/team/<id>/payments`, captain/treasurer; the admin can only mark not received, reverse or
   undo): payments In Review as a swipeable deck with **Approve** and **Not received** (with a reason), team money held
   by others (received by UPI / cash / part), pay players back, record a refund or a cash payment, the history with
   Reverse (asks "never arrived" or "my mistake"), Undo within 7 days and "Paid after all?" for given-up debts.
4. **Approve** and **Not received / Reverse** go through our server (`POST /api/v1/payments/confirm` and `/reject`,
   `src/lib/server/payments.ts`, shared with the website's actions) because the player is told on WhatsApp. The rest are
   direct (`record_payment`, `restore_payment`, `record_handover`, `settle_write_off`).
5. Pay and Payments open in the app from Home, the team page, Teams, a match and the bell.

**Shared with the website:** `shared/payments.ts` (where you stand on the Pay screen, left to pay per team, who owes /
is owed / holds team money, payment chips, the 7-day undo, the date a recorded payment counts from).

## M5. Mobile app, slice 5: adjustments and write-offs (owner asked 24 Nov 2026)

**Status (24 Nov 2026): built on `beta`; no SQL; no phone build until every slice is done.**

**In the app** (the website's words and rules; the database judges every change):
1. **Adjustments on an archived match**, in full: the list (extra cost or refund, who shares it, your part, Pending /
   Counting now / Questioned / Cancelled / Taken back, "Who shares it" for captains), the captain's **Add adjustment**
   form (extra cost or refund, amount in whole rupees, what it's for, reason, who paid or received it, everyone or some
   players, and the "more than the whole match cost" check that shows each player's extra first), **Question this**,
   **Answer**, **Withdraw my question**, **Cancel it**, **This was a mistake**, and the admin's **Settle this**.
2. Adding, cancelling / taking back and the admin's settle tell players on WhatsApp, so they go through our server:
   `POST /api/v1/adjustments`, `/api/v1/adjustments/close`, `/api/v1/adjustments/settle` (`src/lib/server/adjustments.ts`,
   shared with the website's actions). Questions, answers and withdrawing are direct.
3. **Write-offs** on the team profile: a player who asked to delete his account but still owes; the captain picks
   Forgive or Give up, who covers it (the team, or a player who played those matches), a reason, and confirms
   (`write_off_dues`, `write_off_cover_options`).

After this slice the only website links left in the app are Help, Privacy, Terms, Delete account and changing your
number or email (slice 6), notification items for pages not in the app yet, and the admin's match PDF (slice 7).

## M6. Mobile app, slice 6: Help and your account (owner asked 24 Nov 2026)

**Status (24 Nov 2026): built on `beta`; no SQL; no phone build until every slice is done.**

**In the app** (the website's words and rules):
1. **Help** (`/help`): the guide for players and for captains & treasurers (with the website's own pictures) and the
   questions and answers. The text now lives in `shared/guide.ts`, used by the website's /help too, so they never differ.
   Terms, Privacy and the licences stay website pages (opened in the app's browser): they're legal texts with one source.
2. **Email** on Profile: add or change it (a WhatsApp code first, then the link we email; two links when replacing one),
   send the links again, cancel, "can change your number from…", "changed recently". It follows the website's switch
   for adding emails (`emailVerify`, now returned by `GET /api/v1/me`).
3. **Change your number** (`/account/number`): the same blockers (deletion pending, changed recently, no / unconfirmed /
   too-new email), then new number → link to your email (`POST /api/v1/account/number`, our server holds the link key
   and sends the email) → the screen moves on by itself → WhatsApp code to the new number → changed (the notices go via
   `POST /api/v1/account/number-changed`). `src/lib/server/account.ts` is shared with the website's actions.
4. **Delete account** (`/account/delete`): what's erased / what stays / what we remember, hand over captaincy first,
   what's still open, a fresh WhatsApp code, the tick box, Delete (or Request deletion while something's owed),
   Keep my account. The photo goes first, as on the website; the app logs out when it's done.

**Not in this slice: Google sign-in.** It needs Android sign-in keys from the final store signing key (Google Cloud:
an Android OAuth client per app, with the package name and the signing key's SHA-1) and, like the website, the Google
login switch turned on. It's added with the store builds (it needs a native module, so it goes into the one build).

## M7. Mobile app, slice 7: Admin (owner asked 24 Nov 2026)

**Status (24 Nov 2026): built on `beta`; no SQL; no phone build until every slice is done.**

**In the app** (the website's /admin, same words and rules; the database checks "admin" and the fresh code every time):
1. **Admin** card on Profile (admin's account only) → `/admin`: locked until a fresh WhatsApp code (30 minutes), then the
   section chips Overview, Players, Teams, Matches, Activity, Messages, Login changes, Announcements.
2. **Overview**: the figures, the money card with the weekly chart, Needs attention (taps go to the right place),
   the app switches, the mobile app versions, Speed on your phone, Recalculate everyone's Form.
3. **Players** (search, filters, Form, fix details, merge, stop/allow starting teams, delete), **Teams** (figures, open,
   payments, matches, activity, Fix: rename, captain, add/remove a player, delete), **Matches**, **Activity**,
   **Messages** (send due reminders now: `POST /api/v1/admin/reminders`), **Login changes** (undo after the tick box),
   **Announcements** (post, take down). Numbers and emails stay masked, as on the website.
4. **Match PDF** on a finalized match (admin's account): made on our server (`POST /api/v1/admin/statement`), saved on
   the phone and offered to share (WhatsApp, Files, email). Same PDF and the same "Admin made a match PDF" activity line.
5. The admin reads now live in `shared/admin.ts` and `shared/admin-activity.ts`, used by both apps.

Not in the app: the Sentry "test error" buttons (website only; the app's own error alerts are checked with the phone build).

## M8. Mobile app polish round (owner asked 24 Nov 2026, after the first phone test)

**Status (24 Nov 2026): built on `beta`; no SQL; checked on the phone with the next build.**

1. **Speed timings**: the app records its screen waits (admin's phone only, through the existing `log_nav_timing`) as
   "/app/…"; Admin → Speed on your phone shows them as "App: …" next to the website's. Names in `shared/admin.ts` `SPEED_SCREENS`.
2. **Speed** (target: screens visited before open at once; new ones show content within about half a second on 4G):
   - who you are (`me`) and "is this the admin's account" are asked once per login, not before every screen;
   - Profile, a match and a team's Payments make one round of reads instead of 2–4; the email switch is its own read;
   - the main screens' last data is kept on the phone (`mobile/src/lib/query.ts`, app-private storage, cleared on log out,
     a new app version starts fresh). Never kept: Pay and a team's Payments (other players' real UPI IDs), Admin, the account screens;
   - every tap starts the next screen's reads (`lib/prefetch.ts`), and the four tabs are read ahead after login;
   - amounts count up once per app run, in 0.5 s.
3. **Loading outlines** (skeletons, as the website's PageSkeleton) instead of the round spinner, on every screen.
4. **Splash** (changed after the first phone test, owner's decision): Android's launch frame is the split ball with
   "CricSplit" below, centred as one group (`mobile/assets/splash-icon.png` + `splash-frame.json`, made by
   `node scripts/app-splash-icon.mjs`, 184 dp). The animation draws the same picture in the same place and carries on:
   the line through the cut, the tagline word by word, the colour underline, a 1.5 s hold to read it (about 4.7 s, never
   sped up, tap to skip). Plays on every fresh start (install, killed, phone restart) and after 10 minutes or more in the
   background; back sooner: nothing. A whole ball is never shown.
5. **Profile card**: three equal columns, one line each ("Pay time"), the streak chip on the Form line (website too).
   Rows with only a title sit in the middle (the Admin row).
7. **ⓘ tips**: the website's 9 tips are in the app on the same screens (`components/InfoTip.tsx`), with the words in
   `shared/tips.ts` (the website's `src/lib/tips.ts` re-exports it). A test checks every tip is in the app.
6. **Privacy notice and Terms** are app screens (`/legal/privacy`, `/legal/terms`), also from Login and Welcome. The text
   is in `shared/legal.ts`, used by the website's /privacy and /terms too. Open-source licences stay a website page.

## W1. Match page and Payments fixes (owner raised 26 Nov 2026; website built on beta 26 Nov)

Website first, then the app in the next port round. Each item says what changes on the web and in the app.

1. **ⓘ tips hidden behind the Match cost card** (archived and draft matches, any tip in the sky header).
   The tip's bubble opens inside the header, and the Match cost card below is drawn on top of it. Fix: open the
   bubble above everything else on the page (its own top layer), so it shows over the card and the bottom
   buttons. Check every ⓘ on the page, light and dark mode, small screen. App: check the same tips; fix there
   only if they show the same problem. Website fix: the bubble opens in a portal on <body> (`Tip.tsx`).
2. **"Archived" on a match still collecting.** Today a match archives 14 days after it is finalized, paid or not.
   Archiving does two things: it **locks** the match (no reopen; fixes only as adjustments) and it **labels** it
   "Archived". The lock should stay at 14 days: otherwise an unpaid match could be reopened and its shares
   changed weeks later, and extra costs couldn't be added as adjustments. Decision to confirm: keep the 14-day
   lock; show the **"Archived" label only when the match is locked AND settled**. Locked but still collecting →
   **"Match Locked · Collecting"** (owner's wording) with its own ⓘ. When the last player pays, it shows "Archived" by itself.
   If it un-settles later (extra cost, reversal), it goes back to "Locked · Collecting". Same rule anywhere the
   word Archived appears (team match list, filters, admin). Database rules (reopen, adjustments) stay as they are.
   App: same label rule (shared code, `shared/matches.ts` `lockLabel`). **Already done in the app too** (the
   tips parity test needs it); reaches the phone with the next build.
3. **Same as 1** for the Draft tip.
4. **Match name in "Your payments"** (player's Payments tab, and the team Pay screen's "Your payments").
   Each payment shows which match(es) it paid for, as text only, no link: "Royal Strikers · 4 Nov". A payment
   that covered several matches: "Royal Strikers (4 Nov), Thunder XI (28 Oct)"; more than two: "3 matches".
   A payment with no match yet (paid ahead): "Paid ahead". Pay-backs: "Paid back to you". In Review payments
   show the match(es) they will cover once approved. Same oldest-match-first rule as everywhere (reuse
   `match_payments_for`). The player sees only his own payments. Database: `my_payment_matches()`; text:
   `paidForLabel` in `shared/payments.ts`. App: still to do (Payments tab and the team Pay screen).

## W2. Announcements on top of Notifications until seen (owner chose option B, 26 Nov 2026; website built on beta)

Problem: "From CricSplit" sat under the player's own items, so active players had to scroll to find news.
- An announcement the player hasn't seen yet shows **first**, under "From CricSplit", tinted like a new item.
- Opening Notifications marks announcements seen **in the database** (`profiles.announcements_seen_at`,
  `mark_announcements_seen`), so it holds on every phone and browser. Next visit they move into "Earlier", by date,
  mixed with the player's own items. Seen never moves backwards. Until a player first opens the page, anything posted
  after he joined counts as not seen.
- All announcements from the last 90 days are listed (up to 10), not just the last 3. "Now" still marks one that is
  showing on Home.
- `recent_announcements()` gains a `seen` column (older apps ignore it). The bell's dot is unchanged.
- SQL: `20261126140000_announcements_on_top.sql`.
- App: still to do: the notifications screen (`mobile/src/app/notifications.tsx`) pins `seen = false` announcements on
  top and calls `mark_announcements_seen` when opened.

## S. Security round (owner, 26 Nov 2026): four groups, one at a time, each shipped on its own

**Group 1, built on beta 26 Nov** (SQL `20261126200000_input_rules_and_double_saves.sql`):
1. A new match needs its opponent and ground (form and database; older matches keep theirs until edited).
2. Text rules on everything people type, decided in the database (`shared/text-rules.ts` explains them on forms):
   player names English letters, spaces and . ' - (2–50); team and opponent names the same plus numbers (2–40);
   ground letters, numbers, spaces and . , ' - / ( ) # & (2–80); everything else English letters, numbers and simple
   punctuation, no emojis or symbols, a length each (cost 80, short reasons 100, reasons and notes 200, questions 300,
   announcements 80/400). No Indian or other scripts in names (owner). A new login's own name (e.g. from Google) is tidied
   to the rules, never refused. Photos and team logos only from CricSplit's own storage folder.
3. No double saves: the same thing saved twice by the same person within 15 seconds is refused the second time
   ("That was already saved a moment ago"), even when two requests arrive at once.
4. Framing protection was already on (CSP frame-ancestors 'none', X-Frame-Options DENY, HSTS, nosniff); added
   Cross-Origin-Opener-Policy and upgrade-insecure-requests; a browser test checks the headers.
5. Login wording: one message for every number we won't send a code to (sign-ups paused, number held), so the screen
   doesn't tell strangers which numbers had an account. Left: while sign-ups are paused, a registered number still gets a
   code and an unregistered one doesn't; that difference can't be hidden without stopping real players logging in.
   With sign-ups open (normal), every valid number gets a code.
6. Dependencies: Next.js 15.5.29 (3 moderate fixes). App: 22 moderate warnings all come from `glob`/`minimatch` inside
   build and test tools (Expo CLI, Jest); they don't ship in the app. The offered "fixes" downgrade Expo/Jest/Sentry, so
   left until those packages update.
App: the database rules already apply to the app; its forms (required opponent/ground, limits, hints) come in the next
app round, using `shared/text-rules.ts`.

**Group 2, built on beta 26 Nov** (SQL `20261126230000_account_safety.sql`; rules in `docs/SECURITY.md` §9). Owner's
decisions: 6 months for unused numbers; a new login logs out the old one; alerts by bell + email; admin email code on
every new login.
1. Phone checks: Indian mobiles only (10 digits, 6-9), no made-up numbers; adding players, number changes, new sign-ups.
2. "Not on WhatsApp": Meta error 131026 (at once, or later through the new delivery-report webhook
   `/api/whatsapp/webhook`) flags an unregistered player; the captain sees a chip on Players; invites to it stop.
3. Adding players: 20 an hour, 30 a day per captain; 50 current players per team (Admin, Teams: "Most current
   players"); 3 unreachable numbers in a day pause adding for 24 h. The Add player box shows places left.
4. Deleting: the number can't sign up again for 30 days; at most 2 deletions per number in 12 months; dues as before.
5. Logins: one app + one browser (newest wins), bell + email alert for each new device, Profile → Your logins with
   "Log out everywhere". Website "Log out" now ends this browser only (it used to end every login).
6. Number unused 6 months + email on file: an email code first (`/email-check`); admin can "Let in without email code".
7. Admin: an email code for each new admin login (after the WhatsApp code); same browser keeps it 12 hours.
8. Privacy notice: deletion hold and logins added (updated 26 Nov 2026).
App (next app round): call `POST /api/v1/account/session` after login and on resume (ended → sign out; `dormant` →
email-code screen; `admin` → email code before admin screens), Your logins + Log out everywhere (direct rpcs), Add
player limits and "Not on WhatsApp" chip, delete screen text, junk-number check on login (`isJunkMobile`). Until then:
the app's own logins aren't kicked by newer app logins, and a player stuck on the email code sees empty screens in the
app (the website works).
**Owner's steps for Group 2:**
- Vercel (Production and Preview): add `WHATSAPP_APP_SECRET` (Meta app → App settings → Basic → App secret) and
  `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (any long random text you make up). Then Meta app → WhatsApp → Configuration →
  Webhook: callback `https://cricsplit.com/api/whatsapp/webhook`, the same verify token, subscribe to "messages".
  (Beta has no separate Meta app; the webhook is Live only. Without it, only failures Meta reports at once are caught.)
- Make sure your admin account has a confirmed email (Profile), or the admin pages can't open after this ships.
- Bill protection: Vercel → Settings → Billing → spend management (cap + alert); Vercel → Firewall: turn on Attack
  Challenge Mode only if attacked, add a rate-limit rule on `/login` and `/api/*` if offered on your plan;
  Supabase → Organization → Billing → keep "Spend cap" on; Meta → Billing → payment alert/limit for WhatsApp;
  Resend and Sentry: free plans stop at their limit (no surprise bills), check alert emails go to you.
**Group 3: bans, reports and disputes (with section F).** Owner's decisions 26 Nov 2026. Two parts, each shipped on its
own: **3a** account standing (warning, hold, ban), then **3b** reports and money disputes.
Decisions:
1. Only the admin can warn, hold, ban or lift. Captains can report, never punish.
2. Holds come only from the admin. Automatic signals (unreachable-number pauses, login-code floods, upheld reports) only
   show as a flag on the player in Admin; nothing happens by itself.
3. A held or banned captain: the team's treasurer takes over as captain if there is one; otherwise the team shows
   "Needs a captain" in Admin and the admin picks one (Admin → Teams).
4. A banned player is fully locked out (no pay-only screen). His dues stay on the team's books; the captain writes them
   off or collects outside the app, as today.
5. Hold and ban notices: bell + email only (no new WhatsApp template for now).
6. Disputes go straight to the admin; the team's captain (and treasurer) can see them, but don't decide them.

**3a. Account standing** (built on beta 27 Nov 2026; SQL `20261127090000_account_standing.sql`; rules in
`docs/SECURITY.md` §10; app screens in `docs/APP-ROUND.md` 4b):
- Warning: admin, with a reason. Bell + email to the player; nothing else changes; on his record 12 months.
- 14-day hold: he can log in, see everything and pay what he owes, but can't create or change anything else (matches,
  teams, players, costs, announcements, reports). Ends by itself after 14 days. A strip on every page shows the end date
  and "Appeal: email hello@cricsplit.com".
- Ban: all his logins end; login and `me()` give nothing; his number can't sign up again or be moved onto another
  account (Group 2's number hold, with no end date). Dues stay (decision 4).
- Lift: the admin ends a hold or ban early, with a note. Appeals come by email; the admin answers with Lift or Keep.
- Every step is logged (who, when, why) and the player always gets an email saying what happened and why.
- Admin → Players: standing, flags (decision 2), Warn / Hold / Ban / Lift buttons, history. Numbers masked as always.
- Rules in the database: a hold check in every write function except paying; tests in `supabase/tests` and the
  browser tests. App screens (hold strip, banned message) go into `docs/APP-ROUND.md`.
- Privacy notice and Terms: what a warning, hold and ban mean, and how long the record is kept. Also add the owner's
  wording (agreed 26 Nov 2026, add at the next Privacy notice edit): "Who it's for" becomes the 18+ confirmation at
  sign-up, and a new "Your profile photo" section (own photo only, no impersonation, ban if caught or reported); matching
  lines in Terms "Who can use it".

**3b. Reports and money disputes** (built on beta 27 Nov 2026; SQL `20261127120000_reports_and_disputes.sql`; rules
in `docs/SECURITY.md` §11; app screens in `docs/APP-ROUND.md` 4c). Where it lives: "Report a problem" on a match page,
under each of your payments (Payments tab, team Pay), and "Report" next to each teammate on Players; one page
(`/report`); Profile → Your reports (status, CricSplit's note, take it back while open); team Payments → Disputes for the
captain/treasurer; Admin → Reports (Looking into it / Resolved / Dismissed with a note) and Needs attention.
- "Report a problem" on a payment, a match or a player: a reason from a short list + a note (200, Group 1 text rules).
  5 reports a day per player, one open report per item. Not for held players.
- Money dispute ("I paid but it's unpaid", "I didn't play"): raised by the player, goes straight to the admin, visible
  to the captain/treasurer. Resolved with a note shown on the payment. A dispute never changes amounts itself; any fix
  goes through the usual adjustments (14-day lock and reverse freeze unchanged).
- Admin → Reports: reports and disputes together. Open → Looking into it → Resolved (note) / Dismissed. The person who
  raised it gets a bell item when it's closed.
- Privacy notice: what's kept for reports and disputes, and for how long.
- App screens go into `docs/APP-ROUND.md`.
**Group 4:** real-phone testing (offline, slow data, large text, right-to-left languages, folding phones) and a backup
restore test. Website part done on beta 27 Nov 2026:
- Backup restore test: `.github/workflows/restore-test.yml` + `supabase/restore-test/restore_check.sh` (every Sunday and
  on demand; restores the newest nightly backup into a throwaway database on GitHub and checks it; `docs/BACKUP.md`).
  First run passed on the 26 Nov backup.
- `e2e/tests/23-phones.spec.ts`: 200% text, a folded phone's 280px cover screen and a 720px unfolded one (nothing runs off
  the side on the 15 main pages), and no signal mid-use. Fixed what it found: section headings wrap their button
  ("New match" ran off the screen), the match header's team names shrink, and every form says "You're offline, so this
  wasn't saved…" instead of failing silently (`ActionForm`). Slow data was already covered (GitHub's `E2E_SLOW` pass);
  opening a page with no signal shows the offline page (12-install.spec.ts).
- Still for the app round and real phones: the same checks in the Android app (its layout flips for right-to-left
  languages; the website stays left-to-right), and on the owner's OnePlus / a folding phone (pre-store item 4).

## P. Paying by QR (owner, 28 Nov 2026; built on beta 28 Nov)
**Why:** on the first real match (28 Nov) every player's payment failed in Google Pay, PhonePe, BHIM and CRED with
"You've exceeded the bank limit". UPI apps refuse a payment that another app opens pre-filled when the payee is a
personal UPI ID (anti-fraud; NPCI ended person-to-person collect requests 1 Oct 2025). Scanning a QR code works because
the player starts the payment himself: the owner tested a ₹1 QR (amount pre-filled) from WhatsApp in PhonePe, Google Pay
and CRED, all paid. Considered and set aside: making players type the UPI ID (too much effort), a business UPI ID per
treasurer (each treasurer must set one up), a payment gateway kitty (CricSplit can't hold money without an RBI licence;
Razorpay Route to the treasurer is the legal version, kept for later).
**Decided:**
- No "Make Payment" and no app logo tiles. Pay screen, Hand over and Pay players back show the QR code first, with
  **Save QR to gallery** (iPhone: "Save QR to Photos" via the share sheet), the three scan-from-gallery steps and
  "Or copy the UPI ID". On a laptop: scan with the phone.
- When a match is finalized, each player who owes (logged in, had a share, not the collector) gets WhatsApp template
  `cricsplit_match_due`: his own QR code as the image, the match, his share, what he owes in all, and an **I've paid**
  button to the team's Pay screen. Once per player and match (a failed one can go again). The QR asks for everything he
  owes; the note names this match when that's all it covers. Off until Meta approves (`WHATSAPP_MATCH_DUE=on`).
- The QR image is `/api/qr/<token>.png`: details signed with a key from `CRON_SECRET`, valid 7 days, 404 otherwise.
- UTR optional when a player says he paid by UPI (checked when given).
- Rule in CLAUDE.md: a real ₹1 payment from a real phone on Beta before any paying change goes Live.
**Template for Meta** (Utility, English, name `cricsplit_match_due`):
- Header: Image (sample: any QR picture).
- Body: `Hi {{1}}, {{2}} is finalized. Your share is ₹{{3}} and you owe ₹{{4}} in all to {{5}}. Save the QR code above, then
  in any UPI app tap Scan, then the gallery icon, and pick it: the amount fills in by itself. After paying, tap the button
  below to tell CricSplit how you paid.` Samples: Rahul / Sky Hawks v Delhi Dominators on 28 Nov / 273 / 273 / Amandeep.
- Button: Visit website, "I've paid", dynamic URL `https://cricsplit.com/{{1}}`, sample `teams/abc/pay`.
**App:** `docs/APP-ROUND.md` 4g.

## Q. Last seen and WhatsApp delivery ticks (owner, 3 Dec 2026; agreed, GO given; built on beta 3 Dec)

Built as below. SQL `20261203100000_last_seen_and_ticks.sql`; tests `supabase/tests/last_seen_test.sql`,
`e2e/tests/24-last-seen.spec.ts`. Extras: the admin can sort Admin → Players by Last seen / Longest away / Name;
failed messages show Meta's code in plain words; the Privacy notice's admin line now says the admin sees when each
player last opened CricSplit (notice dated 3 Dec 2026). App: APP-ROUND 4j.

**Last seen**
- `profiles.last_seen_at`: set by a cheap function at most once an hour per player (middleware, after the response,
  guarded by a short cookie so most requests skip it). Only the latest time is kept, no visit history.
- Admin → Players: "Last seen …" per player, sortable; Admin home: "Active this week: N of M verified".
  Before it exists for a player, show his last login (`auth.users.last_sign_in_at`).
- Captains and treasurers: "Last seen …" on their own squad's cards (View & Manage), never other teams, never shown
  to players. Behind a new admin switch (Admin → App switches) "Captains and treasurers can see Last seen",
  **off** by default. The database enforces the switch (the read function returns nothing to captains while off);
  tests for both positions.
- Privacy page line, shown only while the switch is on: "Your team's captain and treasurer can see when you last
  opened CricSplit."
- Android app: call the same function on app open/foreground → APP-ROUND item 4j.

**Delivery ticks (admin only)**
- `message_log`: add delivered_at, read_at (failures already via `whatsapp_undeliverable`). Webhook
  (`src/app/api/whatsapp/webhook/route.ts`, `src/lib/whatsapp-webhook.ts`) also passes delivered/read statuses to a new
  security-definer function keyed by `meta_id` + `CRON_SECRET`. No Meta change (field "messages" already subscribed).
- Fix: `account_changed` sends don't save `meta_id` (0 of 6 on Live, 3 Dec), so they can't get ticks.
- Admin → Messages: Sent / Delivered / Read / Failed (reason in plain words) per message; top line "Last 30 days:
  X sent, Y delivered, Z read". "Read" needs the player's read receipts on; older messages stay "Sent".

One SQL file (Beta, then Live). Not a paying change, so no ₹1 test. Update the Feature Guide after the ship.

## R. A treasurer needs a UPI ID (owner, 4 Dec 2026; GO given; built on beta 4 Dec)

Set aside first: per-match collectors (whoever paid the costs collects, no treasurer). Owner kept the treasurer as it is.
- **Making someone treasurer** works only if he has saved a UPI ID (so only verified players). Otherwise nothing
  changes; his card's ⋮ shows "Make treasurer" greyed with "<Name> hasn't added a UPI ID yet. He needs one to collect
  money. Ask him to add it in Profile, then make him treasurer." and **Remind on WhatsApp** (not logged in yet: "Once he
  logs in and adds a UPI ID, you can make him treasurer"; his card keeps Invite on WhatsApp). The database refuses too.
- **A treasurer can change his UPI ID but not remove it** while he's treasurer of an open team: "You're the treasurer of
  X. Players pay you by this UPI ID, so you can change it but not remove it. Ask the captain to pick another treasurer
  first." Removing the treasurer is always allowed.
- **Team page reminder** when the collector (treasurer, or the captain with no treasurer) has no UPI ID: to him "Add your
  UPI ID so players can pay you" (link to Profile); to the captain when it's his treasurer: "<Name>, your treasurer,
  hasn't added a UPI ID, so players can't pay yet" + Remind on WhatsApp + Pick another treasurer.
- Existing treasurers are left as they are (Live had none on 4 Dec). SQL `20261204100000_treasurer_needs_upi.sql`; tests
  `supabase/tests/treasurer_upi_test.sql`, `e2e/tests/02-teams.spec.ts`. Help: "He needs a UPI ID in his Profile first".
  App: APP-ROUND 4k.

## T. Payment screenshot on the Pay page (owner, 4 Dec 2026; live 4 Dec)

**As built:** SQL `20261205100000_payment_screenshot.sql`; server `src/lib/server/payment-proof.ts` (routes
`/api/payments/screenshot`, `/api/v1/payments/screenshot`), words and checks `shared/proof.ts`, Pay page
`src/components/ProofPicker.tsx`, viewer `src/components/ProofView.tsx`, own payments `src/components/MyProof.tsx`;
tests `supabase/tests/payment_proof_test.sql`, `e2e/tests/26-payment-screenshot.spec.ts`, `shared/proof.test.ts`.
Differences from the plan below:
- **No service key.** "Server key" = `CRON_SECRET`, as elsewhere. The server asks `start_payment_proof(key, team,
  hash)` (needs the key *and* the player's login) for a one-off file name; the storage insert policy allows only that
  name, for that player, for 2 minutes. The server uploads the clean copy as the player. Players can't upload anything
  else.
- **Deleting without a service key:** the database marks a file (`delete_marked_at`); for 2 minutes anyone may delete
  (and so read) a marked file, nothing else. The nightly run marks what's due, deletes through the Storage API, then
  `cron_payment_proofs_deleted` records it. Trade-off: a marked file could in theory be listed/read in those 2 minutes;
  only files already due for deletion (30+ days old, replaced or removed). A service key would close it.
- `claim_payment(..., p_proof)` (no `p_proof_hash`): the hash comes with the upload. Duplicate screenshots are refused
  at upload already.
- Account deletion: the nightly run deletes a deleted player's files (within a day), not the delete button itself.
- A UTR-only payment can get a screenshot later from Your payments (not counted as a change).
- The admin sees "Open payment screenshot" on the dispute in Admin → Reports, with how often it was opened.
- App: APP-ROUND 4l. Until then the app needs the UTR for UPI.

**Why:** Google Pay and PhonePe don't let players copy the 12-digit UTR, so few give one. A screenshot of the
payment already shows the UTR, amount, date and who was paid, and players can take it in one tap. Options weighed in
the project doc "Payment & Approval flow": **B (this) now**; A (player replies to the WhatsApp message with the
screenshot) kept for later, it reuses everything below.

**Owner's decisions (4 Dec):** screenshot is the main proof for UPI payments; the UTR box stays as an optional
fallback; screenshot only, UTR only, or both all work. Cash unchanged (no screenshot).

**Owner's answers (4 Dec, 17:42):**
1. A UPI payment needs **at least one**: screenshot or UTR. Neither → refused ("Add your payment screenshot, or the UTR
   if you can't"). Only **PNG and JPG** accepted.
2. Screenshots kept **30 days** after the payment is approved or marked Not received (never deleted while a dispute
   about that payment is open).
3. The admin sees a screenshot **only in a dispute**, with the tick box (decided 17:47, see "Admin view" below).
4. The player can **replace** his screenshot while In Review, not after approval. The payment keeps the time of the
   **first** upload; the treasurer sees "Screenshot changed" (old file deleted). At most 3 changes.

**Security (decided 17:47):** upload through CricSplit's server, not straight to storage.
The server checks the file's first bytes really are PNG or JPG (not just the name), re-draws the picture (drops anything
hidden in it and the photo's location data), and stores the clean copy. Players get no direct write access to storage.
Plus: at most 10 uploads an hour per player; shown only through 5-minute signed links.

**Admin view (decided 17:47; an OTP to the captain was set aside: he may be one side of the dispute, and the
screenshot is the player's):** when a player or captain raises
a dispute about a payment, a tick box "Let the CricSplit admin see the payment screenshot". Only then, and only while
the dispute is open, the admin can open it; every view is logged and both the player and the captain get a bell
"The admin viewed the payment screenshot for your dispute".

**Player: Pay page** (`src/app/teams/[id]/pay/PayPanel.tsx`)
- With an app picked under "How did you pay?" (UPI), first: **Add payment screenshot** (big button, picks from the
  gallery; camera not offered; PNG or JPG only). Hint: "The screenshot from your UPI app after paying. It shows the amount and the UTR."
- After picking: a small preview with **Change** and **Remove**; "Uploading…" then a tick.
- Under it a quiet link **Can't upload? Enter the UTR instead** that opens today's UTR box (open by default if he
  removed the screenshot). Both filled: fine.
- Shrunk on the phone before upload: longest side 1600 px (text stays readable), usually 150–400 KB.
  Only PNG/JPG in; anything else: "Pick a PNG or JPG screenshot." Over 15 MB before shrinking: refused.
- Submit stays disabled while uploading. The "In Review until X approves" text stays.
- Welcome tour step 3 and Help: "Then add the screenshot and submit. The captain approves it."; retake the Help pictures
  (`node e2e/guide/shots.mjs`) in the same ship (rule).

**Storage and database** (one SQL file, e.g. `20261205100000_payment_screenshot.sql`)
- Private bucket `payment-proofs` (not public), 2 MB cap, image/jpeg only (the server's clean copy).
- Upload first, through `/api/payments/screenshot` (web) and `/api/v1/payments/screenshot` (app): checks, re-draws
  (sharp), stores `<team_id>/<player_id>/<random>.jpg` with the server key. No storage write policy for players.
- `payments.proof_path text`, `payments.proof_hash text` (SHA-256 of the original file, worked out on the phone), and
  `proof_deleted_at timestamptz`.
- `claim_payment(..., p_proof text default null, p_proof_hash text default null)`: replaces the 5-argument version
  (drop it; old app builds still work as named arguments with defaults). For UPI it checks the file exists in the
  bucket, is his, isn't attached to another payment, and the hash wasn't used on another non-rejected payment
  ("This screenshot was already used for another payment"). Cash: proof ignored. Open question 1 enforced here.
- `replace_payment_proof(p_payment, p_proof, p_hash)`: his own payment, only while In Review.
- Reading: storage select policy `can_see_payment_proof(name)`: the player himself, or `is_manager(team)` of that team.
  The website shows it through a short-lived signed link (5 minutes), never a public URL.
- Not received / approved: nothing changes in the flow. The bell for the treasurer reads "… paid ₹X (screenshot
  added)" when there is one.
- Clean-up: the nightly job (`/api/cron/reminders`) deletes files 30 days after approval/Not received, plus unattached
  uploads older than a day, through the Storage API (not by deleting rows), and sets `proof_deleted_at`.
  Account deletion removes the player's files too.
- Add new function names to `supabase/dev/_reset_head.sql`, then `build_reset.sh` and `supabase/beta/build.sh`.

**Captain/treasurer: Payments** (`src/app/teams/[id]/payments/page.tsx`)
- Each In Review card: small screenshot thumbnail next to Approve / Not received; tap opens it full screen (pinch to
  zoom, close button). No screenshot: "No screenshot" and the UTR if given.
- History: "View screenshot" while it's kept; afterwards "Screenshot deleted after 30 days".
- The player sees his own screenshot on his payment in Payments too.

**Privacy and Terms**
- Privacy notice (dated the ship day): "If you add a payment screenshot, only you and your team's captain and
  treasurer can see it. It's deleted 30 days after the payment is approved or marked not received." Screenshots are
  not in the nightly database backup (files live in storage).

**App:** new APP-ROUND item 4l (next app round): same flow with expo-image-picker (gallery) and expo-image-manipulator
(already installed), the new `claim_payment` arguments, thumbnail + full-screen view on the team Payments screen.

**Tests and checks** (paying area, so the full set)
- Database: another team's captain can't read a screenshot; a player can't attach someone else's file or a used one;
  same hash refused; cash ignores it; replace only while In Review; rule 1; clean-up function.
- Browser: upload, change, remove, UTR fallback, both, captain sees thumbnail and full view; normal and `E2E_SLOW=1`.
- Mobile tests (unchanged app, but `claim_payment` args) and `shared/` tests.
- Before Live: owner's real ₹1 payment on Beta, then upload the real screenshot from an Android phone (Chrome) and an
  iPhone (Safari), and approve it as treasurer.

**Scale:** each upload is about 0.2–0.4 MB and under a second of server work; Vercel runs many at once. Rough
sum: 100 teams × 15 players × 2 matches a week ≈ 3,000 uploads a week, ≈ 4 GB stored at most with 30-day deletion.
Check the Supabase storage allowance (Free 1 GB, Pro 100 GB) before Live; Admin home could show storage used.

**Size:** about 1–1.5 days. One SQL file (Beta, then Live). Feature Guide and START-HERE updated after "ship it".

## Start each session with

Open a new session in the CricSplit project and paste one line:

- A: `Build section A of docs/NEXT-BUILDS.md on beta.`
- B: `Build section B of docs/NEXT-BUILDS.md on beta. Ask me the open questions first.`
- C: `Build section C of docs/NEXT-BUILDS.md on beta.`
- D: `Build section D of docs/NEXT-BUILDS.md on beta.`
- G: `Build section G of docs/NEXT-BUILDS.md on beta, starting with G1.`
- H: `Build section H of docs/NEXT-BUILDS.md on beta, starting with H1.`
- M1: `Read the project docs CricSplit-MOBILE-PLAN.md and CricSplit-NEXT-BUILDS.md (section M1). Copy section M1 into docs/NEXT-BUILDS.md, then build it on beta, starting with M1a. Ask me for my Expo account name when you need it.`
- M2: `Build section M2 of docs/NEXT-BUILDS.md on beta.`
- M7: done (24 Nov 2026). Next: the one preview phone build for the full check.
- T: `Build section T of docs/NEXT-BUILDS.md on beta. Ask me the open questions first.`

## T2. Screenshot when recording a payment, and "Check before you record" (owner, 5 Dec 2026; GO given; built on beta 5 Dec)

Some players only send their UPI screenshot on WhatsApp. Owner's decisions (5 Dec): screenshot on Record a payment
and on Pay players back (yes), optional (not required), no check box on Approve, a "View screenshot" link on the match
screen (yes).
- **Record a payment / Pay players back:** with UPI picked, an optional **Add payment screenshot** for the chosen
  player (on pay-back cards "Add UPI screenshot (optional)" above Mark paid by UPI). Picking another player drops it.
  Same server checks, storage, 30-day deletion (from the record, as it's approved at once), refusal of a reused
  screenshot. No change afterwards (approved; fix by reversing).
- **"Check before you record"** box on every record form (money in, the refund form, the pay-back cards): the amount,
  player, Cash/UPI and screenshot written out; Go back / Yes, record it. If the player has the same amount In Review:
  "… already submitted ₹X that's waiting for approval. If it's the same money, go back and approve that one instead."
  The box stays up (Saving…) until the save answers, so a double tap can't land on the page behind.
- **Who sees it:** the player it belongs to and the captain/treasurer, like a player's own (never teammates). The
  player sees "View screenshot" on recorded payments (no Change). **Match screen:** "View screenshot" on a paid line
  for the approved payments that paid that match (`match_proofs`): the player his own line, captain/treasurer all.
- **Not caught:** a screenshot forwarded on WhatsApp is re-compressed, so it isn't byte-for-byte the player's original;
  the reused-screenshot check won't spot it. The In Review warning in the box is the guard for that case.
- As built: SQL `20261205110000_record_payment_screenshot.sql` (`payment_proof_files.uploaded_by`;
  `start_payment_proof(..., p_player)`; `take_payment_proof_for`; `record_payment(..., p_proof)`; `match_proofs`);
  `src/app/teams/[id]/payments/RecordForms.tsx`, `PayBackList.tsx`, `ActionForm` `confirm`; Privacy notice wording
  "if you or your captain or treasurer add one". App: APP-ROUND 4m.

## T3. Record a payment: "For which match?" (owner, 5 Dec 2026; option A; GO given; built on beta 5 Dec)

Owner found the "Who paid?" list hard to match to matches, and that the T2 match link showed on another match than he
expected (money clears the oldest unpaid match first). Decision: **option A**, the match choice is a helper; payments are
still not tied to a match (option B, tying money to the chosen match, set aside: it changes the rule used by Who owes
what, Form, reminders, the PDF and the app). Not on Pay players back (the team owes those players a total).
- **"For which match?"** at the top of Record a payment (only when something is owed): "Any match (clears the oldest
  first)", then each finalized match still owed, newest first: "vs ABC XI, 4 Dec · ₹40 left (3 players)".
- Picking a match narrows "Who paid?" to players who still owe for it ("Rahul Sharma, owes ₹10 for this match", plus
  "₹10 In Review" when he has submitted some); picking the player fills in what's left. Editable.
- **Check before you record** adds "Counts for: vs Older FC, 20 Nov (₹100), vs ABC XI, 4 Dec (₹200)." (and any extra kept
  as credit), and warns when an older match takes the money first: "… also owes for older matches, so this clears …
  first. … will still show ₹100 left."
- As built: SQL `20261205120000_team_open_dues.sql` (`team_open_dues(p_team)`, captain/treasurer only, from
  `match_allocation`); `RecordForms.tsx` (`whereItGoes`, `matchLabel`). App: APP-ROUND 4m.

## W3. Matches, waivers and "Confirm it's you" fixes, plus the player card (owner, 6–7 Dec 2026; GO 8 Dec; website built on beta 8 Dec)
Website first (this section); the app's part is planned separately when the app is built (`docs/APP-ROUND.md` 4o).
One SQL file (Beta, then Live).
**Owner's answers (7 Dec):** teammates may see on-time %, pay time and streak on the card: yes. Same tap on names on
the match page: yes. Home's next/last match card shows only matches the player played in: yes. Picked players still
see drafts: yes, as now.
1. **Players see only matches they played** in the team's match list and count (captain/treasurer still see all).
   Home's next/last match card follows the same rule. Picked players still see drafts (as now).
2. **Top card counts every waiver and reduction** ("1 waived · 1 reduced"), not only whole-match waivers; also the
   "÷ N" in "How we got your share".
3. **No Waive button until the match has a cost.**
4. **A waived player can find his match:** Home → Activity gets "Waived"/"Reduced" entries with the reason (SQL:
   `my_activity` skips ₹0 shares today); the match list tags a ₹0 match "Waived", not "Paid"; the bell's per-cost
   waiver message gets the reason.
5. **"Confirm it's you" sends the bot check (Turnstile token).** Cause found in Beta's login logs (6 Dec 10:59):
   with CAPTCHA on in `cricsplit-beta`, every code asked for by Confirm it's you is refused ("no captcha_token"),
   which breaks admin after its 30 minutes, UPI ID change, email change and account deletion (website and app).
   **Must ship before CAPTCHA is switched on for Live (`cricsplit`).**
6. **Payments page lists waivers and reductions** ("Waived · vs XPL 11, 6 Dec · ₹500 · reason"; "Reduced by ₹200 · …"):
   what he'd normally have paid, no effect on dues (SQL: a `my_waivers` function).
7. **Player card on tap (owner, 7 Dec):** tap a name in the squad (players and captains) to open a pop-up with that
   player's Profile card, the same card as on the Profile page and nothing more: photo, name, player type, Form grade
   and label, "x% paid on time across n matches", Matches / On time / Pay time, the on-time streak. No phone, UPI or
   email. One card component shared by the Profile page and the pop-up (website), same in the app (bottom sheet).
   Data: a team-only database function (teammates and admin only) returning those fields; today teammates already
   see grade and match count, the on-time %, pay time and streak are new to teammates (owner agreed).
   Also on the match page: tap a name in "Who owes what" / "Who pays what" for the same card.
8. Also found: "Share with the team" text doesn't mention per-cost waivers when the player still pays something.

**Built (website, 8 Dec):** SQL `20261208100000_w3_waivers_and_player_card.sql` (`even_share`, `waivers_for`, `my_waivers`,
`my_activity(p_limit, p_waivers)` with a `note` column, `player_card`, `notify_match` with cost reasons). The amount
"saved" on Payments/Activity is the player's even share of the waived/reduced costs (cost ÷ everyone on it) minus what
he pays. Card: `src/components/PlayerCard.tsx` (`FormCardBody` shared with the Profile page, `PlayerName` opens it in a
`<dialog>` added to the page on first tap). Tests: `supabase/tests/waiver_reasons_test.sql`, `notifications_test.sql`,
`e2e/tests/27-matches-waivers-card.spec.ts`. The app keeps calling `my_activity(p_limit)` without waiver rows until 0.5.3.

## W4. Match page polish, match log, Activity page, short IDs (owner, 9 Dec 2026; GO 9 Dec; website built on beta 9 Dec)
Owner's answers: "Ground Fee" everywhere (other cost types unchanged); short IDs shown at the bottom of the match and
team pages (everyone), in Admin search and on the match PDF; the match log covers changes to the match, not notices.
1. Tappable names (player card) look like plain names: no underline.
2. Match page: no "Collected ₹X so far" line; the cost type "Ground" is "Ground Fee" everywhere (`CAT_LABEL`,
   `cat_label()` in SQL, icons, PDF). The venue field is still called "Ground".
3. **Match log** (captain, treasurer, admin): `public.match_log(p_match)` builds plain lines from `audit_log` (match
   created/finalized/reopened/archived/details changed, costs added/changed/removed, waivers with reasons, reduced
   and charged-anyway players, extra costs and refunds). A closed "Match log" card near the bottom of the match page,
   10 lines then "Show more". Payments aren't tied to a match, so they aren't in it.
4. Cost card: "Split among 2" and "Paid by **name**" on two lines.
5. Waiver lines show the amount taken off vs what the others pay: "Reduced ₹5 (Ground Fee): Birthday",
   "Waived ₹15 (Ground Fee): Injured" (`usual_share`); Payments and Activity use the same rule now (replaces W3's
   even share). A fully paid player's line under the green "Paid" tag: "8 December, 2026 · Google Pay" (`fullDays`).
6. Home → Activity: "your share ₹15" in the amount; "See all" opens the new **Activity page** (`/activity`, 30 at a
   time, "Show older"; `my_activity(p_limit, p_waivers, p_before)`, up to 50).
7. **Short IDs**: `teams.short_id` (T- + 5) and `matches.short_id` (M- + 6), random, unique, no 0/O/1/I
   (`new_short_id`), existing ones filled in. Admin search finds a match by its ID or its team's ID.
SQL: `supabase/migrations/20261209100000_w4_match_log_short_ids.sql`.

## W5. Reduced amounts, Active/Closed teams, team delete rule (owner, 9 Dec 2026; built on beta 9 Dec)
1. Home → Activity: "Your share: ₹15".
2. Waived costs show no amount, only which cost: "Waived (Ground Fee): Player of the match" (match page, Payments,
   Activity). Reduced fees show by how much: what he'd have paid without the reduction (the cost less the other
   players' reduced fees, shared among the other full payers and him; `normal_share` in SQL, the same sum in
   `shared/match-view.ts`) minus what he pays. Reasons keep their own capitals (`Chip asWritten`).
   The cost editor's Reduce fee box reads "Pays ₹ ___" (what he pays, not how much is taken off).
3. Teams list: "Active" (green) or "Closed" (grey) instead of "Settled"; money owed/held/owed to you still shows
   instead of the tag when there is some. Close (only when everyone is settled, no drafts, nothing In Review) and
   reopen (captain, any time) already existed (`close_team`, `reopen_team`).
4. Deleting a team: the admin now has the captain's rule: only with no finalized matches, payments or handovers.
   A real team is closed instead, so players keep their records.
SQL: `supabase/migrations/20261209200000_w5_reduced_amounts_and_team_delete.sql`.

## W6. Add cost: rounding, share options, summary line, tab follows the category (owner, 10 Dec 2026; GO 10 Dec; website built on beta 10 Dec; SQL `20261210100000_split_round_down.sql`)

Found by the owner testing Add cost on Beta.
- **Rounding goes to the captain.** Every normal share is rounded **down** to the rupee; the rupee or two left over
  goes to the captain, else the person who paid, else the fixed fallback (smallest id; owner chose option A: all the
  extra to one person, at most ₹1 less than the number of players). Before: nearest rupee, so the captain could pay
  less than the others (₹56 among 5, one reduced to ₹10: others ₹12, captain ₹10; now ₹11 and ₹13). Same in
  `shared/money/split.ts` and `compute_split()` (parity test); adjustments use it too. The SQL re-splits draft matches;
  finalized ones keep their amounts. **Changed 18 Dec 2026:** the leftover rupees are shared out, see W25.
- **Reduce fee / Waive only on Everyone.** Some players / One player have no dropdown: ticking a player means he pays,
  including a player waived for the whole match (saved as "charged"). Older costs that already have a reduction or
  waiver on Some/One player keep it (and its dropdown). Leaving Everyone drops its reductions, with a one-line notice.
- **Summary line** under the tabs instead of the fixed tips: "Ground Fee · ₹56 split between 5 players (1 reduced)",
  "Food · ₹56 split between 3 players", "Drinks · ₹56 charged to <name>".
- **Tab follows the category** on a new cost until a tab is picked by hand: Ground Fee, Balls, Umpire → Everyone;
  Food, Drinks → Some players; Travel, Kit, Other leave it. Never when editing.
- **ⓘ next to "Split between"** (`TIPS.split`): the three tabs and where the extra rupee goes.
- App: `docs/APP-ROUND.md` 4q (0.5.3).

## W7. "Waive match fee" and "How the split works" (owner, 10 Dec 2026; GO 10 Dec; website built on beta 10 Dec; SQL `20261210120000_match_waiver_everyone_only.sql`)

- **Waive match fee** (owner chose option B): the whole-match waiver now covers only **Everyone** costs (ground,
  balls, umpire), including Everyone costs added later. Food, drinks and One player costs still count; inside a cost the
  captain can still reduce his fee or charge him anyway. Button "Waive match fee"; the form says what it waives
  ("Waives ₹400 (Ground Fee). Food, drinks and one-player costs still count."); no button until there's an Everyone
  cost. `resplit_expense()` changed; the SQL re-splits draft matches, finalized ones keep their amounts. Cost editor
  preview follows the same rule (website and app); W6's "charged" for match-waived players on Some players dropped.
- **How the split works** on every finalized (and archived) match page, for everyone who played (shares were already
  open to them since 19 Nov, so no privacy change): each cost opens to show who paid it (credited back), who shared it
  by name, reductions and waivers by name with reasons, the sum ("₹46 for 4 players: ₹11.50 each, rounded down to
  ₹11. Amandeep Singh pays the extra ₹2 so it adds up"), each person's amount; then "Your share − paid upfront = …"
  and "Still looks wrong? Ask <captain>, or report a problem". Written from the saved amounts, so older matches
  (nearest-rupee rounding) read "rounded up". Words in `shared/split-explain.ts` for the website and the app.
- App: `docs/APP-ROUND.md` 4r (0.5.3).

## W8. Paid-upfront sum on the match page; no self-paid One player cost (owner, 10 Dec 2026; GO 10 Dec; website built on beta 10 Dec; SQL `20261210140000_no_self_paid_single.sql`)

Found by the owner on Beta (Okhla XI): Test Player One bought his own ₹50 drink as a One player cost paid by him. The
money was right (team balance: ₹79 share − ₹50 upfront − payments = ₹29), but the match page showed "₹79" and "Paid
₹50 upfront (Drinks)", which reads as "the team owes him ₹50".
- **Who owes what:** for anyone who paid something upfront, one more line: "₹79 share − ₹50 paid upfront = ₹29 to pay"
  / "= team owes him ₹25" / "team owes you …" (`netText` in `whoOwes`, the match's own costs only).
- **One player paid by that same player is refused** (website and app editors, and `save_expense()`): "<name> paid
  for it himself, so there's nothing to split. No need to add it." One player stays for costs someone else paid
  (a player's drink, gloves or fine). Costs already saved stay; editing one means changing who paid or deleting it.
- Polish (owner, 10 Dec 2026): Costs and "How the split works" merged into **Match costs** (on a finalized match each
  cost opens to show its split; "Tap a cost to see how it was split"); cost lines and "How we got ₹X" say "Shared among All" or
  "Shared among 3 of 5"; the first sentence no longer repeats the names; one report link (at the foot of the page).
- App: `docs/APP-ROUND.md` 4s (0.5.3).

## W9. "Who pays you back" for players the team owes (owner, 10 Dec 2026; GO 10 Dec; website built on beta 10 Dec; SQL `20261210160000_owed_back_bell.sql`)

A player who paid more upfront than his share is told who pays him back: the team's collector (treasurer, else captain).
Not shown to the collector (he holds the money).
- **Team page** (under "Team owes you"): "Amandeep collects the team's money, so he'll pay you back once the others have
  paid. You'll see it under Payments when he does. How paying back works" (→ `/help#paid-back`, which opens that answer).
- **Home:** "Your teams owe you ₹25. Amandeep will pay you back once the others have paid." Several teams: "Each team's
  collector pays you back: Amandeep (Sky Hawks), Ravi (Office XI)." Names from `team_roster` (profiles aren't readable
  by teammates).
- **Match page:** his own line "… = team owes you ₹25. Amandeep will pay you back" (`whoOwes` `collector`).
- **Bell:** on finalize, kind `owed_back`: "The team owes you ₹25" / "<match>: you paid ₹56 upfront and your share is
  ₹31. Amandeep collects the team's money and will pay you back once the others have paid." → team page. In
  `notify_match()`; not the collector, not whoever finalized. Test in `notifications_test.sql`.
- **Help:** FAQ "The team owes me money. When do I get it?" (`id: paid-back`); "How is a match's cost split?" and the
  captain's Add costs steps updated; pictures `captain-cost` (who paid, tabs with ⓘ, summary line) and
  `captain-finalize` (Match costs) retaken; guide shots hide the bottom bar (`data-bottom-bar`).
- App: `docs/APP-ROUND.md` 4t (0.5.3).

## W10. "Understand the Split Better" (owner, 11 Dec 2026; GO 11 Dec; website built on beta 11 Dec; no SQL)

On every finalized match, under Match costs, a section that opens like a dropdown (closed at first): the match as a
table, like the owner's spreadsheet but turned for phones. Players down the side (names stay put while it scrolls
sideways), one column per cost of this match only (no empty Balls/Umpire columns; two of a kind = "Food", "Food 2"),
then Share, Paid upfront and Owes / owed; a Total row. The reader's row is highlighted; reduced and waived cells are
marked. No download (owner). Built by `splitTable` in `shared/split-explain.ts`. Help: "How is a match's cost split?"
mentions it, with a picture (`faq-split-table`; FAQs can carry a picture now, website and app).
- App: `docs/APP-ROUND.md` 4u (0.5.3).

## W11. Payment messages, UPI pay-back screenshot, advance switch, PDF look, Back keeps your place (owner, 11 Dec 2026; GO 11 Dec; website built on beta 11 Dec; SQL `20261211100000_advance_switch_and_payback_screenshot.sql`)
- **WhatsApp when a captain/treasurer records a payment** (three new Utility templates, submitted by the owner 11 Dec):
  `cricsplit_payment_recorded` (money in: amount, UPI/cash, the match(es) it cleared oldest first, e.g. "Sky Hawks vs
  Delhi Dominators (28 Nov)" / "2 matches, latest …" / "your Sky Hawks balance", balance left), `cricsplit_money_sent`
  (pay-back in cash, what the team still owes) and `cricsplit_money_sent_screenshot` (pay-back by UPI, the captain's
  screenshot as the picture; a 5-minute private link Meta downloads). Words: `src/lib/payment-messages.ts`. Not sent for
  a former treasurer paying back out of money he still holds (he isn't a manager). Logged in Admin → Messages.
- **Owner's decisions:** a new template (not the approved "payment approved" one), refunds and pay-backs too, the
  screenshot only on pay-backs, the player may see the captain's UPI ID in it (exception to the masking rule, agreed
  11 Dec), and the screenshot is **required** for a UPI pay-back (database rule; cash needs none).
- **Admin switch "Players can pay in advance"** (`advance_open`, off by default): while off, the database refuses a
  recorded payment or an "I've paid" above what the player owes now (In Review counts as paid). Pay-backs, refunds and
  existing credits untouched.
- **Match PDF:** logo in the green header, the details stacked (Date, Ground, Finalized, Match ID, Team ID), money at
  a glance with a progress bar, shaded rows and coloured tags.
- **Back keeps your place:** back arrows (`TopBar`/`HeroHeader` `back`, the match page, Admin) go back in history when
  the screen they point to is the one just behind (`BackLink`, `src/components/BackButton.tsx`), so it isn't reopened
  at the top. Test 29.
- App side: `docs/APP-ROUND.md` 4v.

## W12. Pay back waits for the money (owner, 11 Dec 2026; GO 11 Dec; website built on beta 11 Dec; no SQL)
- The owner asked for Pay back to stay off until everyone has paid; agreed instead: **live once the collector holds
  enough team money to cover that player** (a team that keeps playing rarely has zero dues), plus a **"Pay from my own
  pocket"** link that asks first. Team page Dues: the button greyed (still opens Payments). Payments and the former
  treasurer's Pay screen: a waiting card with how much is in hand. Display only; the database rules don't change, and
  "Paid a different amount, or on another day?" still allows part payments. Rule and words: `shared/payback.ts`.
- App side: `docs/APP-ROUND.md` 4w.

## W13. Fix: a player who paid upfront showed a wrong "paid on" date (owner, 11 Dec 2026; SQL `20261211120000_upfront_covers_own_match.sql`)
- Ammy paid ₹40 upfront for the ground (share ₹10); the match said "Paid 6 December · Cash", a payment that was for an
  older match. Money that wasn't a payment (his upfront) was counted against his oldest match. Now what a player paid
  upfront in a match covers his own share in that match first (`player_match_dues`, `player_covered_paise`), in every
  "which payment for which match" place: Who owes what, the match PDF, screenshots on the match, "Your payments", the
  Pay note, and the Reverse lock. Amounts owed don't change.

## W14. Dues by match, pay-back per match, WhatsApp to the player owed (owner, 11 Dec 2026; GO 11 Dec; SQL `20261211140000_dues_by_match_and_owed_message.sql`)
- **Dues tab:** with two or more matches being collected, chips "All matches" / "vs Lions, 4 Dec"… (`?dues=<match>#dues`);
  a match shows who still owes for it (left, In Review, part paid), who the team owes for it, and "₹X of ₹Y collected ·
  N still to pay". Reminders still send the player's total. Words and rows: `shared/dues-by-match.ts`.
- **Pay players back card** and its check box: "For vs Lions, 4 Dec", or each match with its part. `team_owed_back_by_match`:
  per match, upfront less share there; what's been paid back comes off the oldest match first; money paid in advance has
  no match.
- **match_allocation** now lets a player's upfront pay his own share in that match first (as W13 does for dates).
- **WhatsApp `cricsplit_match_owed`** (approved 11 Dec) at finalizing, to each registered current player the team owes
  for that match (never the collector), only if the team owes him overall; amount = upfront − share, at most what's owed
  overall. Switched with the QR message (`WHATSAPP_MATCH_DUE`). `match_owed_message_data`.
- App side: `docs/APP-ROUND.md` 4x.

## W15. Pay-backs follow the order matches were finalized (owner, 11 Dec 2026; SQL `20261211180000_payback_order_by_finalized.sql`)
- Found on Beta: Aman XI (dated 10 Dec) was finalized after Old Tigers and Fiery Hunks (11 Dec), so the pay-back for it
  was named "Fiery Hunks". What the team owes per match (Dues filter, pay-back card) and the match(es) a pay-back
  message names now go in the order the team came to owe it (first finalized). Player dues keep match-date order.

## W16. Home's next match, cost amount size, Payments History (owner, 11 Dec 2026; SQL `20261211200000_team_payment_matches.sql`)
- **Home, Next/Last match:** two matches on the same day showed the older one; same-day matches now go newest-made first.
- **Add a cost:** the big ₹ amount had shrunk to 16px on phones (the 9 Dec no-zoom rule caught it); `.amount-hero` boxes
  are left out of that rule (they're ~52px, so no zoom).
- **Payments → History:** 10 at a time, "Show 10 more"; each payment names its match(es) ("For vs Wipro, 11 Dec";
  `team_payment_matches`, `forMatchesText`); **Reverse** only while the admin switch **"Captains can reverse payments"**
  (`reverse_open`, off by default; owner: back later in a Pro version) is on, and always for the admin. The database
  enforces it (`20261211220000_reverse_switch.sql`), so the app's Reverse is refused too. Undo stays.

## W17. Match PDF: clearer, and saving it on iPhone (owner, 12 Dec 2026; SQL `20261212100000_statement_details.sql`)
- **Download on iPhone:** the PDF opened full-screen with no Back or Save (home-screen app has no browser bar). The button
  now fetches the PDF and opens the phone's Share sheet (Save to Files, WhatsApp, Print); computers download it. Errors
  show under the button (the route answers JSON when asked with `x-cricsplit-fetch: 1`).
- **Left column tags:** Own share (collector), Waived (date = finalized), Paid back (blue, with when/how), Team owes ₹X,
  ₹X due, Paid. Paid on shows how: "11 Dec · Google Pay".
- **Under the table:** one line per player the team owed (paid ₹X upfront, share ₹Y, owed ₹Z, paid back or still to pay),
  a key for the tags, and a "How the money moved" box. "Payments as on …" sits in the money card.
- New internal function `match_paybacks_for` (which pay-backs settled a match); `admin_match_statement` adds upfront,
  owed, paid-how and paid-back per player. Methods come out as words (UPI/Cash), never IDs.
- Pinch-to-zoom: left as it is (owner).

## W18. Bell count, bottom bar, Record a payment, theme kept (owner, 13 Dec 2026; SQL `20261213100000_bell_unseen_from_database.sql`)
- **Bell 2, list 1:** the bell decided "announcement seen" from a note in one browser, the list from the database. Now
  `my_bell_status()` returns `unseen_announcement` (same rule as `recent_announcements().seen`); the website uses it.
  Notifications lists every unread item (was capped at 100). App: APP-ROUND 4z.
- **Bottom bar** lines up with the page's cards at every width (same side margins as `ui.page`; was up to 24px wider).
- **Record a payment:** with "Players can pay in advance" off, only players who owe are listed; nobody owing → a note
  instead of the form. History and In Review names open the player card (former players plain text).
- **Light/Dark and Hide amounts kept:** React's full redraw after error #418 wiped `data-theme`/`data-hide` from <html>,
  so a dark phone turned the site dark in Light mode. `KeepChoices` (layout) puts them back from this device's storage;
  the status bar colour follows the chosen theme too.

## W19. Bottom bar as liquid glass, lens on the selected tab (owner, 13 Dec 2026; no SQL)
- `.glass-bar` (globals.css): see-through glass (blur 22px, saturate 1.8), bright top edge, inner glow; dark variant.
  Refraction faked with the shine (backdrop distortion is Chrome-only and heavy). "Reduce transparency" → solid bar.
- `.glass-lens`: a bright pill behind the selected tab (white in light, light glass in dark); slides 260ms to a tapped tab
  at once; hidden on screens that aren't one of the four tabs; no slide with "Reduce motion". Replaces the dot.
- Inactive labels `text-ink/65` for contrast over the glass. Help pictures retaken. App: APP-ROUND 4z (0.5.3).

## W20. Bottom bar slims while scrolling down (owner, 13 Dec 2026; style 1, icons only; no SQL)
- `useCompactOnScroll` (TabBar): after 10px down past the top, the bar goes 68 → 52px, labels fade (still read by screen
  readers), + button scales to 0.8 (transform, so tabs and the lens don't move). Full again after 10px up, at the top
  (≤ 8px), on a tap of the bar, or on another screen. Ignores the bounce past either end; never on pages under 80px of
  scroll; checked once per frame. "Reduce motion": changes without animation. CSS `.tabbar-body` in globals.css.

## W21. Approve another way; "Approve it instead" (owner, 15 Dec 2026; SQL `20261215120000_approve_with_method.sql`)

Found by the owner testing a one-payer match on Beta: a player said he'd paid by UPI but handed over cash. Approving
kept "Google Pay" in the history and the match PDF; recording the cash instead was refused (the money was In Review,
advance payments off) only after the whole form was filled in; "Not received" would have given him a late mark.
- **As built:** `confirm_payment(p_payment, p_method default null)`. `'cash'` on a UPI claim clears the app and UTR;
  `'upi'` on a cash claim sets "Other UPI app". Amount and the player's locked payment time never change (Form
  unchanged); the audit log keeps before/after with who. Server action and `/api/v1/payments/confirm` take an optional
  `method`. In Review card: "Paid in cash instead?" / "Paid by UPI instead?" → **Approve as cash / UPI** (card has
  `id="review-<payment>"`).
- **Record a payment:** money In Review counts as paid (as the database's advance check does). Players whose whole due
  is In Review are listed above the form ("Already In Review", **Approve it instead** → their card) and left out of
  "Who paid?" while advance payments are off; part In Review reads "owes ₹200 more (₹100 In Review)".
- Tests: `supabase/tests/approve_with_method_test.sql`, `e2e/tests/32-in-review-approve.spec.ts`. App: APP-ROUND 4aa.

## W22. Pay buttons rest as "In Review"; bottom button width (owner, 16 Dec 2026; no SQL)

- **Home:** the dark card's button asks only for what isn't In Review yet ("Pay ₹X now" with X = owed − In Review);
  with everything owed In Review it shows a resting "In Review" pill (not a link).
- **Match page (player):** when what's left on the match is all In Review (`my_in_review`), the pinned Pay button
  becomes a resting gold "In Review"; part In Review keeps "Pay ₹X".
- **`BottomAction`:** as wide as the page's cards and the tab bar (max 30rem, 29rem from 640px), not 32rem.
- Tests: `e2e/tests/32-in-review-approve.spec.ts` (second test). App: APP-ROUND 4ab.

## W23. "Take it back" (owner, 16 Dec 2026; SQL `20261216100000_take_back_payment.sql`)

Owner asked whether a player should be able to change a payment after sending it. Decided: no editing (it would let
someone lock an early time with a placeholder), but he can **take it back** while it's In Review.
- **As built:** `take_back_payment(p_payment)`: only the player himself, only his own "I've paid", only In Review. The
  row stays (status `rejected`, `reject_kind = 'withdrawn'`, `not_received = false`, reason "Taken back by the player"):
  no late mark, Form unaffected, UTR free to reuse, screenshot deleted on the usual schedule. `restore_payment` refuses
  it (no Undo). Bell `payment_taken_back` to the collector, nothing to the player. Home → Activity leaves it out.
- Website: **Take it back** (asks first) under the payment in Your payments (Pay screen and Payments tab); chip "Taken
  back" for the player and in the captain's History; new Help question (`take-back`).
- Tests: `supabase/tests/take_back_test.sql`, `e2e/tests/32-in-review-approve.spec.ts` (third test). App: APP-ROUND 4ac.

## W24. "Take it back": a limit, the count for captains, "he took it back" (owner, 16 Dec 2026; GO 16 Dec; built on beta 16 Dec; SQL `20261216120000_take_back_limit.sql`)
- **Why:** a player could send a made-up UTR, take it back before the captain marks Not received (no extra late mark),
  and send it again, looking paid in the meantime.
- **Limit:** at most 2 take-backs per player per team in 7 days. The third is refused: "You've taken back 2 payments in
  this team this week. Ask your captain to help." The payment stays In Review. Still no late mark for taking back.
- **Count for the captain:** on each In Review card, "Took back N payments in the last 30 days" (muted, under "N earlier
  payments not received"). From `team_taken_back_counts(team)`: captain, treasurer, admin only (database-checked).
- **Same moment:** the database already let only one through. Now, when the player took it back first, Approve says
  "Rahul took this payment back, so there's nothing to approve" and Not received says "... nothing to mark"; on the
  website the message shows at the top and the card goes (`gone` in `ActionResult`). Before: "Only pending payments
  can be confirmed" / "That payment was already rejected".
- Tests: `take_back_test.sql` (limit, 7/30-day windows, count permissions, messages); browser
  `32-in-review-approve.spec.ts` "Take it back limit"; checked by hand with two connections at the same moment.
- App: APP-ROUND 4ad.

## W25. Leftover rupees shared out (owner, 18 Dec 2026; GO 18 Dec; code review finding 5; SQL `20261218100000_share_leftover_rupees.sql`)

W6 gave the captain everything left over: up to ₹1 less than the number of players, not "a rupee or two".
- Normal shares are still rounded **down** to the rupee. The whole rupees left over go out ₹1 each: the captain first
  (else the person who paid, else the smallest id), then the other players on a normal share in the match's player-list
  order. Any paise go to that first person. Waived and reduced players take none. The captain never pays less than
  anyone on a normal share; shares differ by at most ₹1 (₹1.99 when the bill has paise; the owner's example).
- **List order:** A to Z by name, A-Z capitals ignored, then player id: `byPlayerOrder` (`shared/player-order.ts`) for
  both cost editors, `name_key()` in the database. `split_parity.mjs` checks the split and the order agree.
- `compute_split()` gives rupees out in the order it's handed the players; `resplit_expense()` and `add_adjustment()` (extra costs
  and refunds on archived matches) pass them in list order.
- **How the split works:** "₹109.99 for 11 players: about ₹10 each. Amandeep Singh pays ₹10.99, 9 players pay ₹10 and
  Vikram Rao pays ₹9, so it adds up." Older matches keep their sentence. Help and the Add cost ⓘ reworded.
- Finalized matches keep their amounts. The SQL doesn't re-split drafts (none had costs on 18 Dec); a draft follows the new
  rule when its costs, players or waivers next change.
- App: `docs/APP-ROUND.md` section 14.

## W26. Repeat last match (owner, 19 Dec 2026; GO 19 Dec; SQL `20261219100000_repeat_last_match.sql`)

First of two builds to make CricSplit quicker than other cricket apps; the second is the team join link (W27, below).
- **Where:** "Repeat last match" above the match list on the team page, and at the top of New match (`?repeat=1`). Captain
  and treasurer only, once the team has a match.
- **Filled in:** last match's players (still in the team), ground, today's date, and the costs **Everyone** shared, each with
  its amount to change or untick. Opponent empty.
- **Never copied:** food for some players, one-player costs, waivers, reduced fees, who paid, extra costs added after
  archiving, write-off covers.
- **Who paid for these?** One choice for all copied costs, only from the players ticked as playing (as in Add cost; owner,
  19 Dec). The person creating the match at first, if he played. Unticking the payer asks again. Change it per cost
  afterwards if different people paid.
- The match is a draft: nobody owes anything until it's finalized.
- Database: `create_match_with_costs` calls `create_match` and `save_expense`, all or nothing (at most 20 costs).
- **Also fixed:** New match keeps what was typed when a save is refused (`keep` on `ActionForm`); before, React emptied it.
- Tests: `repeat_match_test.sql`, `33-repeat-match.spec.ts`. App: APP-ROUND section 15.

## W27. Team join link (owner, 19 Dec 2026; GO 19 Dec; SQL `20261219200000_team_join_link.sql`)

- The captain makes the link once (Team profile, **Team join link**), then **Share join link** posts it in the team's WhatsApp
  group. A player opens it (team name and logo only, never players, dues or numbers), logs in with his WhatsApp code and taps
  **Ask to join**. The captain gets a bell: **Approve** or **Decline**.
- Only the captain approves (not the treasurer, not the admin). A declined player is told by bell only, with no reason.
- The link expires after 7 days; the captain can switch it off sooner. Sharing again while it's live keeps the same link. A
  number the captain already added goes straight in, no duplicate. Team size limits, holds and bans apply. New players need
  "New players can sign up" on; while it's off the card says so, and players already on CricSplit can still use the link.
- **Filled in while building (owner can change):** 5 requests a day per person; 50 waiting per team; 7 days before asking a team
  again after a decline; unanswered requests go after 30 days. Approving doesn't count towards the captain's 20-an-hour add
  limit (that's there for WhatsApp invites, and these players are already registered). The captain sees name, photo, masked
  number and "Was in this team before".
- **Where else:** the number waiting on the team page's "Add player" shortcut; "Waiting for the captain to let you in" on the
  player's Home; a new player does Welcome first and comes straight back (`/welcome?next=`).
- Database: `team_join_links`, `team_join_requests` (no direct access); `share_join_link`, `stop_join_link`, `team_join_link`,
  `join_link_info` (the only one open to logged-out visitors), `ask_to_join`, `my_join_requests`, `team_join_requests_list`,
  `answer_join_request`. Page `/join/<code>`; error reports never carry the code.
- Tests: `join_link_test.sql`, `34-join-link.spec.ts`. App: APP-ROUND section 16.
- Both W26 and W27 before launch.

## W28. Who's playing (availability) (owner, 19 Dec 2026; GO 19 Dec; part 1 on `beta`, SQL `20261219220000_availability.sql`; part 2 not started)

Before a match the captain asks who's playing; the "In" list fills in the match afterwards. Before the launch rules and team
requests (owner: "now").

**Owner's decisions (19 Dec)**
- Only the **captain** asks (not the treasurer).
- Answers: **In**, **Out**, **Maybe**. Maybe doesn't count towards the players needed.
- The captain can answer for a player (phone replies, players not on CricSplit yet).
- An **admin switch** turns the whole feature on and off.

**The switch:** Admin → App switches, "Captains can ask who's playing" (`availability_open`), **off by default** on both
databases, so a ship changes nothing until the owner switches it on. While off, the database refuses asking and answering (the
app too) and every screen hides it; nothing is deleted, and it all comes back when switched on.

**Part 1**
- **Ask who's playing** (team page): opponent, ground, date, start time, players needed (11), reply-by time. The captain can
  change it or cancel it. Bell to the team's registered players; he shares the link in the WhatsApp group himself. No automatic
  WhatsApp (no new template).
- **The page** (team members only, after login; the link shows nothing to anyone else): In / Out / Maybe, changeable until the
  reply-by time; names and counts for the whole team ("9 In, 3 Out, 4 haven't replied"). After the reply-by time only the captain
  can change answers. An answer the captain gave says so.
- **Home** and the team page show the open question with the player's own answer.
- **Create match** (captain, or the treasurer, who can already make matches): New match opens with the opponent, ground, date and
  the In players ticked; he fixes no-shows there. The match is the usual draft.

**Part 2: the waiting list.** Once the needed number is In, the next In waits in order. When someone drops out, the first one
waiting moves up and gets a bell.

**Never:** an answer makes nobody owe money, isn't used for Form, and shows no numbers or dues. Answers live in their own tables,
never in a match's player list (that list decides who shares the costs).

**Suggested while planning (owner can change):** 3 open questions per team at most; only current players count; questions are
deleted 30 days after the match date (owner, 19 Dec); bells: asked, cancelled, moved up (not one per answer).

App part: a later round (`docs/APP-ROUND.md` section 17), hidden by the same switch.

**Part 1 as built (19 Dec)**
- Pages: `/teams/<id>/playing/new` (ask), `/playing/<id>` (answer, everyone's answers, share, create match, call off),
  `/playing/<id>/edit`. A stranger, a wrong link and the switch being off all show the same "Nothing to see here".
- "Cancel" is called **Call off this match** on screen (a "Cancel" button beside "Cancel" was confusing).
- **Filled in while building (owner can change):** 10 questions a day per captain, 200 answers an hour per person; match within 6
  months; 2 to 30 players needed; reply-by suggested as 8 pm the evening before; no bell when details change (the form says to
  share the link again); a later reply-by time opens replies again; once the match is made answers close, and deleting that
  draft opens the question again; after the match date only the captain and treasurer still see it, on the team page, to make
  the match. The captain's own answer isn't limited by the reply-by time.
- Database: `availability_questions`, `availability_answers` (no direct access); `ask_availability`, `change_availability`,
  `cancel_availability`, `answer_availability`, `my_availability`, `availability_question`, `create_match_from_question`
  (calls `create_match`). Nightly clean-up `cricsplit-availability`.
- Tests: `availability_test.sql`, `35-whos-playing.spec.ts`, `shared/availability.test.ts`.
- **Team page tidied (owner, 20 Dec, option A):** no "Ask who's playing" or "Repeat last match" cards, and no New match button by the
  Matches heading. The round New match shortcut opens a menu from the bottom (`NewMatchMenu`): New match, Repeat last match, Ask
  who's playing. Only one way to start → a plain link. Open questions stay on the page as cards. New ways to start go in this menu.
  Home's New match and the + in the bottom bar open the same menu (owner, 20 Dec): choose what to do, then the team. One team: its
  name is in the menu and he goes straight there. More: `/new`, `/new?do=repeat`, `/new?do=ask` list only teams where he can do it
  (asking: captain only, fewer than 3 open). One way to start, or matches paused: the + is a plain link to `/new`.
- **Help and Privacy notice (19 Dec):** two Help questions (`#whos-playing`, `#ask-whos-playing`) and three Privacy lines (what's kept,
  who sees it, 30 days), notice dated 19 December 2026. They show whether or not the switch is on, so ship them and switch it on
  together. The notice promises to announce important changes first: the owner posts an announcement before switching it on.
- For part 2: `answered_at` is when the current answer was first given (saying In again keeps it), so it gives the queue's order.

## W29. Launch rules (owner, decided 14 Dec 2026; GO 20 Dec; on `beta`, SQL `20261220130000_launch_rules.sql`)

1. **One team per person** (`one_team_only`, on): captain or treasurer of only one open team; playing in others is unlimited; closing
   frees the slot. One trigger, `guard_one_team` on `teams`, covers starting, handing over, appointing a treasurer and reopening (two
   requests at once too). Roles someone already has are never taken away. Moving between captain and treasurer of the same team is
   fine, so a ban still hands over to the treasurer. Exempt: the admin's own account, and the admin's Make captain and Merge
   (`cricsplit.admin_roles`, set only inside those functions).
   Screens: no New team button, and `/teams/new` says "You already run a team" (`one_team_stops_me()`).
2. **30 current players per team** by default (was 50), written only in `default_team_max()`. The admin's own limit per team stays.
3. **Give up behind a switch** (`give_up_open`, off): captains see only Forgive, the database refuses Give up. Old Give ups stay and can
   be settled. With it off, a leaver who won't pay is forgiven, or his deletion waits.
- **Left out (owner, 20 Dec):** a treasurer can't step down himself; he asks his captain, or the admin changes it.
- Help: new "Can I run more than one team?"; "What does writing off mean?" no longer describes Give up (the form does, when it's on).
- Tests: `launch_rules_test.sql`, `37-launch-rules.spec.ts`. The other tests run with the one-team rule off, because they give one person
  many teams. App: APP-ROUND section 18.

## W30. Team requests (owner, decided 14 Dec 2026; GO 20 Dec; on `beta`, SQL `20261220180000_team_start_requests.sql`)

While "Anyone can start a team" (`teams_open`) is off, people ask, and the admin answers.

- **The person:** Start a team (Home, Teams, `/new`) opens `/teams/new`. It shows the request form (team name, city, roughly how many
  players, how he heard of CricSplit), then where he stands: sent, on our list, declined with the reason (and the form again), or
  approved: the normal form with his team name filled in (he can change it).
- **Refused at the form:** account not set up, on hold or banned, stopped from starting teams, already runs a team, 3 requests in 7 days (30 until the
  owner's test, 20 Dec), or more players than a team may have (the form shows the limit).
  One open request at a time (waiting, on the list, or approved and not used).
- **The admin:** a bell for each new request, Overview → Needs attention, and Admin → Team requests (To answer, Not yet, Answered):
  Approve, Not yet, Decline. Declining needs a reason: three ready-made ones (a note can be added) or Other with a note; always one line,
  no links. Flags: an open team with the same name (capitals, spaces and dots ignored), already runs a team, asked before.
- **An approval** gets him past the switch only, for one team, and doesn't expire (owner's pick). Holds, the per-player block and the
  one-team rule still apply, and a refused try doesn't use it up. Turning the switch on settles a waiting request when he starts a team.
- **Messages:** bell, WhatsApp and email. Queued in `account_notices` (detail = team name, then the reason on a second line) and sent by
  the server with `CRON_SECRET`, so the admin never receives the email address; the daily run retries what wasn't picked up. Templates:
  `cricsplit_team_request_approved`, `cricsplit_team_request_waitlisted`, `cricsplit_team_join_request_declined` (the odd name is the
  owner's). Their buttons are fixed to cricsplit.com, so on Beta they open Live. They don't depend on `WHATSAPP_ACCOUNT_NOTICE`.
- **Players allowed per team** (second file, `20261220200000_team_limit_setting.sql`; owner's test, 20 Dec): Admin → App switches. The
  usual limit (30) is now a number in `app_numbers`, read only through `default_team_max()`; every team without its own limit and the
  request form follow it at once. Lowering it removes nobody. A waiting request above it is flagged and can still be approved.
- Not to be mixed up with `team_join_requests` (W27: asking a captain to let you into his team).
- Needs attention gets these from `admin_team_requests('open')`, not `admin_attention()`: the installed app crashes on a kind it doesn't know.
- Kept: until answered and used, then 90 days; a deleted account's go at once. Help, landing page and Privacy notice updated.
- Same-name teams were built on their own: W31.
- Tests: `team_requests_test.sql`, `src/lib/team-requests.test.ts`, `38-team-requests.spec.ts`. App: APP-ROUND section 19.

## W31. Teams with the same name (owner, decided 14 Dec 2026; GO 20 Dec; on `beta`, no SQL)

Same names stay allowed. When two of a person's teams share a name (capitals, spaces and dots ignored, as in Admin → Team requests), each
shows its captain under the name: "Captain Rohit Sharma", or "Captain: you". Everyone else sees no change.

- **Where:** Teams (dark card, list, Closed teams; the search finds these by captain too), Payments (Pay buttons, which then get the logo as
  well, Teams you collect for, Your payments, waived and reduced fees), the Pay page (logo and captain at the top, captain on the receipt),
  and Home (what you owe, My teams) and the "Which team?" lists of New match (owner, 20 Dec).
- Closed teams and teams he has left count too: their payments are in his history.
- **Same captain's name on both** (or it couldn't be read): the team ID is added, "Captain: you · T-7KQ3P".
- **How:** `sameNameLabels` in `shared/teams.ts`; `getSameNameLabels` in `src/lib/data.ts` reads the captain's name from `team_roster`
  (players of the team can already see it), and asks only when two names match. `SameNameLine` in `kit.tsx`.
- **Not changed:** the bell, Activity, next match and Who's playing cards, WhatsApp, the match PDF, the join link page, and everything
  about the payment itself (QR, UPI note, amount, who gets it).
- Tests: `shared/teams.test.ts`, `39-same-name-teams.spec.ts`. App: APP-ROUND section 20.

## Later (website): who pays for a waiver or reduction (owner, 9 Dec 2026, not planned yet)
When waiving or reducing a fee, the captain/treasurer chooses who covers it: **from his own pocket** (he pays the
difference himself) or **the team** (shared among the other players, as today). Decide how it shows in shares,
dues, the match log and the PDF when this comes up.

## WhatsApp messages 5 at a time, with a stop (owner, 28 Dec 2026; GO 28 Dec; on `beta`, no SQL)

`SendLine` (`src/lib/send-line.ts`), used for the daily reminders and the messages after finalizing: 5 at a time, and no more tries once WhatsApp
hasn't answered 3 times in a row (too slow, unreachable or an error on their side; a refused number is an answer). Reminders not tried stay due and go
out with the next run; QR messages not tried are listed as failed in Admin → Messages. The daily run does its clean-ups first, reminders last.
About 2 s a message (an estimate) and Vercel's 300 s limit: roughly 700 a day. A real job queue only at hundreds of teams.

## Before the Play Store launch: speed for a small share of players (28 Dec 2026, idea, not approved)

Today only the admin's own taps are timed (`nav_timings`). With many teams, also time a small share of players' taps: only the kind of screen and the time,
never who; show the typical time and p95 in Admin. Needs one SQL file and a line in the Privacy notice.
