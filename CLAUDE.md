# CricSplit: notes for AI coding sessions

App for splitting and collecting cricket team expenses. Owner: Amandeep (captain/admin). Plain-English answers;
when he asks for an explanation first, don't touch code until he says GO.

## Planned work

**New look, approved 23 Dec 2026:** `docs/under-lights/README.md` ("Under Lights"). Build one group per session on `beta`, look only.

`docs/NEXT-BUILDS.md`: one brief per feature group, with the owner's decisions. Build one section per session, on `beta`.

After shipping a feature, update the owner's **CricSplit Feature Guide** doc (Claude Docs, https://claude.ai/artifact/Vph8NPxmWzzZ9EFe2sma87):
the feature's row (what, who, where, rules), "The rules in numbers", "Player questions" and "Coming next". Plain English.

## Code map (Graphify)

A knowledge graph of the code, rebuilt locally in about 15 s (no AI calls, nothing leaves the machine):

```sh
uv tool install "graphifyy[sql]==0.9.97"   # once per workspace (pinned; upgrade only to releases 2+ weeks old)
graphify update .                          # build or refresh graphify-out/ (git-ignored)
```

Use it to orient before reading files:
- `graphify query "who can create a new match"`: the pieces involved, with file and line.
- `graphify explain "path::symbol"`, e.g. `graphify explain "supabase/migrations/20261111150000_match_reminders.sql::public.team_match_progress()"`.
- `graphify path "MatchList()" "public.team_match_progress()"`: how two things connect.
- `graphify-out/GRAPH_REPORT.md`: overview (communities, hubs).

Refresh with `graphify update .` after changing code. `.graphifyignore` leaves out generated SQL copies.

## Where things live

- Next.js 15 App Router + server actions (`src/app`, `src/lib/actions`), Tailwind v4 tokens in `src/app/globals.css`.
- The public front page (31 Dec 2026): `src/app/page.tsx` and `src/components/front/` (`FrontPage.tsx` the words, `engine.js` the split,
  scroll and sizes, `ground.js` the pictures and players on a 2D canvas, `demos.js` share/pay/approve/Form/features, `sound.js`, `img/`).
  All its styles are inside `.fp`. The pictures load after the words, sounds only when asked for. No logo intro on it. Files it needs go
  through `import`, not `public/` (logged-out visitors get the login page for most `public/` addresses: see the matcher in `src/middleware.ts`).
  Cricket rules the owner set: never more than 11 on the field (others share the bill from the bench), everyone inside the rope and facing the
  pitch, at most 5 outside the 30-yard circle, the bowler without a cap and just left of the stumps, batters in another kit (cream when the
  fielders wear white), one kit per visit. His own ground: good grass, tall nets, cars and bikes behind them, plain fields; never houses or a
  worn pitch. No charge for a lost ball. No "howzat" sound. He approves changes as a private prototype first, then says "beta".
- The website's other pages (31 Dec 2026): Help, Terms, Privacy, Licences, Log in, join link, PDF check and the short messages have two
  looks at the same address. Logged-out visitors on a computer or tablet get `src/app/site/` and `src/components/site/` (styles inside
  `.site`); phones and logged-in players keep the app's own pages. `src/lib/website.ts` decides, the middleware rewrites. The words and data
  are shared files beside the app's page (`parts`, `text`, `state`, `statement`, `info`, `notice`), so change them once. A new Help question
  goes in a group in `src/components/site/faq-groups.ts`. Tests: `e2e/tests/53-website-pages.spec.ts` (`PC` in the helpers is a computer).
- Supabase: every rule is in `supabase/migrations` (RLS for reads, security-definer functions for writes, audit triggers).
  The owner runs each new migration in the Supabase SQL Editor; send him the file. Beta first, then Live.
- Live = branch `main` → cricsplit.com. Beta = branch `beta` → beta.cricsplit.com (own Supabase project). Work goes to `beta`;
  merge to `main` only when he says "ship it". See `docs/ENVIRONMENTS.md`.
- Privacy: phone numbers and UPI IDs always masked (admin too); emails visible only to the player; never ask him to paste secrets.
- Notifications (section H, `20261123200000_notifications.sql`): the bell. Items are written only by `notify()`, called
  from triggers on the event tables (same transaction), never for the person who acted (account changes excepted), only
  for registered players, kept 90 days. `HeaderBell` sits in `GroundHead` (and Home's own header);
  list at `/notifications`, tap-through `/notifications/<id>` marks read. New event → add it to a trigger and a test in
  `supabase/tests/notifications_test.sql`. WhatsApp only for high-priority events.
- Account safety (section G, live 23 Nov 2026; rules in `docs/SECURITY.md` §8): triggers on `auth.users`
  (`guard_contact_change`, `after_email_change`, `guard_signup`, `handle_auth_user`) guard number/email changes. Anything that
  touches `auth.users` must keep them working; the admin undo bypasses them with `cricsplit.admin_undo`. `CRON_SECRET` is
  also the server key for number-change links and the code sender's check. Notices: `src/lib/account-notice.ts` (queue in
  `account_notices`). Real Supabase types differ from plain text (e.g. `auth.users.email` is varchar(255)): cast to `text`
  when returning them; the test shim (`supabase/tests/supabase_shim.sql`) mirrors the real types.
- Mobile app (M1, `docs/MOBILE-API.md`): the app is a second client of the same Supabase. Most actions are "direct"
  (the app calls the database function with the player's login); anything that sends WhatsApp/email or needs a server
  secret goes through `/api/v1/*` (`apiRoute` in `src/lib/server/api.ts`: bearer token, never the service key), sharing
  `src/lib/server/<area>.ts` with the web's server action. `app_config` + `admin_set_app_version` ask old apps to update.
  The app is `mobile/` (Expo, its own package.json; how to build and install: `docs/MOBILE-APP.md`). Code both apps use
  lives in `shared/` (no React/Next/Node imports; web imports `@shared/*`, old `src/lib` paths re-export it).

- Shared screenshots (0.7.0, Android): `mobile/src/lib/shared-picture.ts` and our own phone code in `mobile/modules/shared-picture` (docs/APP-ROUND.md, last
  section). The amount and UTR read from the picture only fill in boxes, never prove anything. Google's ML Kit is named in the Privacy notice:
  change both together.
- The same payment used twice (2 Jan 2027): `src/lib/server/proof-look.ts`, `shared/doubts.ts`, `payment_doubts`. It warns the captain or treasurer and never refuses.

- Match PDF (2 Jan 2027; replaces the older note about a 16pt gap in the project doc WORKING-NOTES): `src/lib/statement-pdf.ts` draws, in the design's own
  pixels (794 × 1123); `statement-view.ts` holds every word and the split; `server/statement.ts` reads the data with the admin's login and refuses to make a
  PDF if the two pages don't add up. Look at samples before pushing: `PDF_OUT=/tmp/pdfs npx vitest run src/lib/statement-pdf.test.ts`.

- Speed (28 Dec 2026): never ask a table for rows and let RLS do the filtering: the database then checks every row in the app. Always
  filter by team, match or player (`onlyTeams`, `batches` in `shared/batches.ts`). In SQL, filter inside each sum, not only at the end.

- No answer (28 Dec 2026): every page that loads something calls `mustAnswer()` (`src/lib/server/answered.ts`) before it returns, so a silent
  database gives an error page and never a made-up ₹0 (a unit test checks every `page.tsx`). Time limits: `src/lib/wait-limits.ts`.

## Always / never (owner's rules; read before changing anything)

- **Always:** work on `beta`; Live (`main`) only when the owner says "ship it". Explain first and wait for GO when he
  asks. SQL as a file he runs, `cricsplit-beta` first, then `cricsplit`. Name environments exactly (Vercel
  Preview/Production, `beta`/`main`, `cricsplit-beta`/`cricsplit`). Update the project doc CricSplit-SECURITY-LIST
  with any security change, and CricSplit-START-HERE after a ship.
- **Never:** weaken or remove a database rule, RLS policy, privacy mask, rate limit, security header or test to make
  something pass. Show a phone number or UPI ID unmasked, or an email to anyone but its owner. Ask the owner to paste a
  password, key or token. Use the Supabase service key. Open a UPI app with a pre-filled payment. Merge Dependabot PRs on
  GitHub (redo the update on `beta`). Force-push or delete `main`. Change or bypass the lock on `main`.
- If a change would touch any "never" item, stop and ask the owner first.

## Checks (owner's rules, updated 6 Dec 2026)

**The lock on `main`** (GitHub ruleset "Protect Live (main)"): GitHub refuses any commit on `main` unless the checks
**Website tests passed** and **Mobile app tests passed** succeeded on that exact commit (they run when it's pushed to
`beta`). `main` can't be force-pushed or deleted. Nobody is allowed to bypass it. So never ship a commit GitHub hasn't
passed. Never write the skip-ci marker (the words skip and ci in square brackets) anywhere in a commit message: GitHub
then skips all tests and the commit can't be shipped. Docs-only and app-only pushes pass in about a minute on their own.

**Before every push to `beta`** (on our side):
- Always: code checks + unit tests, database tests, and the mobile app tests.
- Browser tests, small changes (wording, layout, admin pages): only the tests for the screens touched.
- Browser tests, risky areas (money maths, paying, login/account safety, permissions/RLS, notifications, migrations):
  the **full** set at normal speed. The slow-network round (`E2E_SLOW=1`) is left to GitHub.

**GitHub** runs everything on every push: code, unit and database tests, and the full browser set at normal and slow
speed side by side (about 15 min); the app tests on every push (about 2 min); the full set again every night at 03:15
India time on `main`. The **Safari round** (`safari.yml`, 28 Dec 2026) runs the 105
most important browser tests in Safari's engine as an iPhone, on pushes to `beta`; it reports but isn't part of the lock. Read it with the others
before "ship it" (it can't run in the workspace: the engine can't be downloaded here). Don't sit waiting for it: push, tell the owner, and check the result before "ship it" (report a
failed `beta` run at once). A failed nightly run on `main` is reported in the next session.

**"Ship it":**
1. Before: GitHub passed on `beta` for the exact commit being shipped (the lock enforces it too); any SQL for this
   ship confirmed on Live (`cricsplit`) with a read-only query. Paying changes also need the owner's ₹1 test (below).
2. Ship by fast-forwarding `main` to that commit (`git push origin origin/beta:refs/heads/main`). If `main` has
   anything `beta` doesn't, stop and ask.
3. After, a quick Live check: Vercel **Production** deploy READY on that commit; cricsplit.com home, login and a team
   page load; no new errors in Vercel runtime logs or Sentry.

```sh
export PGHOST=localhost PGPORT=54329 PGUSER=postgres POSTGREST_BIN=/var/tmp/e2e/bin/postgrest
npx tsc --noEmit -p . && npm run lint && npx vitest run
npm run db:test                  # database rules and permissions
npm run e2e:up && npx playwright test   # browser tests on a phone-sized screen; E2E_SLOW=1 for slow network
cd mobile && npm run typecheck && npm run lint && npm test   # the mobile app (also runs the shared/ tests)
```
A fresh workspace has no test database: start Postgres 16 on port 54329 (trust auth) and download PostgREST
(`POSTGREST_VERSION` in `.github/workflows/tests.yml`) to `/var/tmp/e2e/bin`.

**Real money (owner, 28 Nov 2026):** before any change to how players pay ships to Live, the owner makes a real ₹1
payment on Beta from a real phone with each of Google Pay, PhonePe and CRED (and Paytm if at hand). Tests can't
move money: on 28 Nov every UPI app refused CricSplit's "Make Payment" links to a personal UPI ID, which no test
could catch. Never open a UPI app with a pre-filled payment for a personal UPI ID (`upi://pay`, `intent://`,
`gpay://` etc.): UPI apps refuse it. Paying is by QR code (`src/components/PayByQr.tsx`).

Every new migration also gets an undo file with the same name in `supabase/undo` (rules in its README), sent to the owner
with it. What to do when Live breaks: `docs/WHEN-THINGS-BREAK.md`. Server messages: use `serverLog(message, { area, level? })`
(`src/lib/server/log.ts`), never `console.error`; it hides personal details and keeps the message 30 days in Sentry.

After adding a migration: add new function names to the drop list in `supabase/dev/_reset_head.sql`, then run
`supabase/dev/build_reset.sh` and `supabase/beta/build.sh`.
