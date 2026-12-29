# CricSplit mobile app: how to build, install and test

The app lives in `mobile/` (Expo SDK 58, React Native, Expo Router, TypeScript). It's a second client of the same
Supabase projects as the website: see `docs/MOBILE-API.md` for what it calls, and the project doc
**CricSplit-MOBILE-PLAN.md** for the overall plan.

## Two copies of the app

| | Beta | Live |
|---|---|---|
| Name on the phone | CricSplit Beta | CricSplit |
| Package / bundle ID | `com.cricsplit.app.beta` | `com.cricsplit.app` |
| Database | Beta Supabase | Live Supabase |
| Website it links to | beta.cricsplit.com | cricsplit.com |
| Gold "Beta: test data only" strip | yes | no |
| Link scheme (reserved, not used yet) | `cricsplitbeta://` | `cricsplit://` |

Picked by `APP_VARIANT` (`beta` unless set to `live`) in `mobile/app.config.ts`. Both can be installed side by side.
Only public values are in the app (the Supabase URL and publishable key). Never put a secret in `mobile/`.

## Build profiles (`mobile/eas.json`)

| Profile | What | Database |
|---|---|---|
| `development` | dev build (APK) for live reloading with `npx expo start` | Beta |
| `preview` | installable APK for testers (internal distribution) | Beta |
| `production` | Play Store / App Store builds (later, once the store accounts exist) | Live |

Builds run on Expo's servers (no Android Studio, no Mac). The free plan has a monthly build allowance, so builds are
started by hand, never on every push.

## One-time setup (owner)

1. **Expo account**: `cricsplit` (hello@cricsplit.com), with the team `cricsplits-team`. Done.
2. **Project** `cricsplit`, owned by `cricsplits-team`, ID `464e2d9f-e247-48b7-b279-b4ac1bea96cb` (in
   `mobile/app.config.ts`). Done 23 Nov 2026.
3. **First build, once, from your PC** (it creates the Android signing key, which Expo keeps safe):
   ```sh
   cd mobile
   npm ci
   npx eas-cli@latest login            # your Expo account
   npx eas-cli@latest build --profile preview --platform android
   ```
   Answer **Yes** to "Generate a new Android Keystore?". The build takes 10–20 minutes; the link to the APK appears
   in the terminal and on expo.dev.
4. **Builds from GitHub after that** (optional): expo.dev → Account settings → Access tokens → create a token named
   "GitHub". Add it yourself as the repository secret `EXPO_TOKEN` (GitHub → Settings → Secrets and variables →
   Actions). Then GitHub → Actions → **Build Android app** → Run workflow. Never paste the token into a chat.
5. **Sentry (optional)**: on expo.dev → the project → Environment variables, add `EXPO_PUBLIC_SENTRY_DSN` (the same
   value as the website's `NEXT_PUBLIC_SENTRY_DSN`; plain text, all environments). Without it, the app sends no
   error alerts. Source maps need `SENTRY_AUTH_TOKEN` (secret) too; later.

The signing key's SHA-256 (expo.dev → project → Credentials → Android) goes into
`public/.well-known/assetlinks.json` and the WhatsApp one-tap template, alongside Play's own key later.

**App Links (0.5.1, 4 Dec 2026).** Website links to the screens the app has (`/dashboard`, `/notifications`,
`/payments`, `/teams`, `/teams/<id>`, `/teams/<id>/pay|payments|players`, `/matches/<id>`) open the app when it's
installed; the list is `APP_LINK_PATHS` in `mobile/app.config.ts`, and `src/app/+native-intent.tsx` turns each into its
app screen. Login, number-change and other links still open on the website. Android checks
`https://<site>/.well-known/assetlinks.json` when the app is **installed**, so that file (both packages with their
SHA-256, a public fingerprint, not a secret) must be live on the site before the build is installed; if a link still
opens the browser, reinstall the app. Opened inside WhatsApp's own browser without the app, the website hands the page
to the phone's browser (Android) or shows how to open it in Safari (iPhone): `src/components/InAppBrowser.tsx`.

## Push notifications (0.6.0): owner's one-time setup

The app gets pop-ups for every bell item. The database sends them to Expo's push service
(`supabase/migrations/20261229200000_push_notifications.sql`); Google's Firebase delivers them to Android phones.
Two things only the owner can do, both in his own browser. Nothing is pasted into a chat, and nothing goes into the code.

1. **Firebase project and app file**
   - console.firebase.google.com → Add project → "CricSplit" (Google Analytics: off).
   - Add app → Android → package `com.cricsplit.app.beta` → Register → download `google-services.json`.
     Add a second Android app with package `com.cricsplit.app` (Live) and download the file again: the new file covers both.
   - expo.dev → the CricSplit project → Environment variables → Add → Name `GOOGLE_SERVICES_JSON`, Type **File**,
     upload `google-services.json`, environments Preview and Production, visibility Secret. Delete the file from Downloads.
2. **Firebase's sending key for Expo**
   - Firebase → Project settings (gear) → Service accounts → Generate new private key (a .json file downloads).
   - On the PC, in `mobile/`: `npx eas-cli@latest credentials` → Android → `preview` → Google Service Account →
     Manage your Google Service Account Key for Push Notifications (FCM V1) → Set up → Upload, and pick that file.
     Do the same for `production`. Then delete the file from Downloads.
3. **SQL**: run `20261229200000_push_notifications.sql` on `cricsplit-beta`, then (after the phone test, with "ship it")
   on `cricsplit`. Undo: `supabase/undo/20261229200000_push_notifications.sql`.
4. **Build 0.6.0** as usual, open the app, allow notifications when Android asks, then from another login (the website on
   the laptop) do something that rings his bell, e.g. record a ₹1 cash payment for him: a pop-up should arrive within seconds,
   and tapping it opens the right screen. Profile → Notifications: switch Payments off, repeat: no pop-up, the bell still rings.

Without step 1 the app still builds and works; it just gets no pop-ups. Website pop-ups and Approve / Not received
buttons on the notification come later.

## Install on the OnePlus

Open the build's link on the phone (or scan its QR code on expo.dev), download the APK, allow "Install unknown apps"
for the browser when Android asks, and install **CricSplit Beta**. A newer preview build installs over the old one
(your login stays).

## Asking old apps to update

Admin page → **Mobile app versions**. "Oldest allowed": any app older than this shows only "Please update
CricSplit" with a button to the update link (for now the latest APK link from expo.dev; later the Play listing).
The app's own version is `version` in `mobile/app.config.ts` (0.5.1 on 4 Dec 2026: login check once, faster saves, App Links). Raise "Oldest allowed" only when an old
app would break.

## Checks

```sh
cd mobile
npm run typecheck && npm run lint && npm test   # also runs the shared/ money, phone and wording tests
```

GitHub runs these when a push changes `mobile/` or `shared/` (`.github/workflows/mobile.yml`). The website's tests
(`tests.yml`) run on every push except one that changes only `mobile/` (to save Actions minutes, owner's decision
24 Nov 2026); they also run the `shared/` tests (`npx vitest run`). Both can be started by hand ("Run workflow").

### Opening, speed and what's kept on the phone

- **Splash**: `src/components/Splash.tsx` and `src/lib/splash.ts` (when it plays). The launch frame and its layout come from
  `node scripts/app-splash-icon.mjs` (writes `assets/splash-icon.png` and `assets/splash-frame.json`); `imageWidth` in
  `app.config.ts` must equal the frame size there (184). Change the picture only through the script.
- **Kept on the phone**: `src/lib/query.ts` `PERSISTED` (which screens) in the app's private storage, cleared on log out.
- **Speed**: the admin's phone records screen waits; see Admin → Speed on your phone ("App: …").

### Maestro flows (on the phone, against Beta)

Install Maestro on your PC (maestro.dev; on Windows it runs under WSL or with Java), connect the phone with USB
debugging on, open CricSplit Beta once, then:

```sh
cd mobile
maestro test maestro/login-welcome-home.yaml                          # test number 9000000011, code 123456
maestro test -e NUMBER=9000000012 maestro/login-welcome-home.yaml     # another test number
maestro test -e NUMBER=9000000020 maestro/login-on-hold.yaml          # needs a test number that's on hold
maestro test -e NUMBER=9000000010 maestro/slice2-tour.yaml            # Home, a team, its squad, the bell, Profile
```

Test numbers 919000000011–20 always get the code 123456 on Beta (`docs/ENVIRONMENTS.md`) and are never sent a
real WhatsApp message.

## Checking screens without a phone build

EAS free-plan builds are slow, so screens are checked in a browser first: `mobile/preview/` renders the app with
react-native-web against the local test copy and puts each screen next to the same website screen
(`mobile/preview/README.md`). Close to the phone, not exact; one phone build at the end is the final check.

## Code layout

| Where | What |
|---|---|
| `mobile/src/app/` | screens (Expo Router): `login`, `welcome`, `on-hold`; signed in: `(tabs)/home`, `(tabs)/teams`, `(tabs)/profile`, `team/[id]`, `team/[id]/squad`, `team/new`, `notifications`; `_layout.tsx` holds the gates |
| `mobile/src/lib/data.ts`, `actions.ts`, `query.ts` | the reads (same database functions as the website's pages), the changes, and the screen data cache (TanStack Query) |
| `mobile/src/lib/session.tsx` | login, profile, hold and app-version state; `gate.ts` picks the screen (same order as the website) |
| `mobile/src/lib/supabase.ts`, `secure-storage.ts` | Supabase client; the login is kept encrypted, its key in the phone's keystore |
| `mobile/src/lib/api.ts` | calls to `/api/v1` with the player's login (add player, save profile) |
| `mobile/src/theme/` | colours from the website's tokens (light and dark), Urbanist font |
| `shared/` | money maths, phone numbers, profile rules, wording and version checks used by both apps |
