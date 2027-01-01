# Live and Beta

CricSplit runs as two separate copies of the same app:

| | Live | Beta |
|---|---|---|
| Address | cricsplit.com | beta.cricsplit.com |
| Code (git branch) | `main` | `beta` |
| Vercel environment | Production | Preview (branch `beta`) |
| Supabase project | the original project (Mumbai) | `cricsplit-beta` (Mumbai) |
| Data | real teams and money | test teams and players |
| Google login | on | off (mobile number only) |
| Nightly backup | yes | no |
| Error alerts (Sentry) | yes, tagged `live` | yes, tagged `beta` |

Beta shows a gold "Beta: test data only" strip on every screen and is hidden from search engines.

## Uptime check and error alerts (Sentry, 23 Dec 2026)

- `/api/health` answers 200 `{"ok":true}` when the website is up and the database answers, else 503 `{"ok":false}`. Open to
  anyone, so it never says why (the reason is in the Vercel logs, `health: ...`). A yes is kept 30 s on Vercel's edge.
- Sentry's uptime monitor (one included, so Live only) opens it every 5 minutes; down after 2 failed checks. (The landing page
  is a saved copy that still opens when the database is down, so checking that isn't enough.)
- Handled problems (refused or failed login codes, failed uploads, a failed daily run) go through `serverLog()` to the Vercel
  logs and to Sentry -> Explore -> Logs (30 days), tagged `live` or `beta`. They never email. Admin -> Overview -> "Test from
  server" sends one test error and one test log line.
- Error spike emails, one alert each for `live` and `beta`: the same error more than 10 times in an hour.

## How changes reach players

1. New work is pushed to the `beta` branch, so it appears on beta.cricsplit.com.
2. Test it there.
3. When it's good ("ship it"), `beta` is merged into `main`, so it appears on cricsplit.com.
4. Database changes: run each new SQL file on **Beta first**, then on **Live**.

## Setting up Beta (once)

### Supabase
1. New project: name `cricsplit-beta`, region **South Asia (Mumbai)**, a strong database password (save it in your password manager).
2. SQL Editor → New query → paste all of `supabase/beta/beta_setup.sql` → Run. Expect "Success. No rows returned".
3. Authentication → Sign In / Providers:
   - **Phone**: on.
   - **Google**: off. **Email**: on, with **Secure email change** on (a change sends links to the old and new address).
   - Optional, to log in as test players: under Phone, **Test phone numbers and OTPs**:
     `919000000011=123456,919000000012=123456` (and so on up to `919000000020`).
4. Authentication → URL Configuration: Site URL `https://beta.cricsplit.com`; Redirect URLs `https://beta.cricsplit.com/**`.
5. Authentication → Hooks → **Send SMS hook** → HTTPS → URL `https://beta.cricsplit.com/api/auth/send-sms` → generate a secret → copy it (it starts with `v1,whsec_`) straight into Vercel as `SEND_SMS_HOOK_SECRET` (below).
6. Project Settings → API: copy the **Project URL** and the **anon / publishable key** for Vercel.
7. Emails (same as Live; added 23 Nov for section G):
   - Authentication → Emails → **SMTP Settings**: custom SMTP through Resend — host `smtp.resend.com`, port `465`,
     user `resend`, password = the Resend key "Supabase Beta" (sending only), sender `noreply@cricsplit.com`, name `CricSplit`.
     (Live uses the key "Supabase Integration"; the app itself uses "CricSplit app (Vercel)".)
   - **Templates → Change email address**: subject `Confirm your new email address`, body as on Live:
     `<h2>Confirm your email</h2><p>Tap the link below to add this email to your CricSplit account.</p><p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change&next=/profile">Confirm my email</a></p><p>If you didn't ask for this, you can ignore this email.</p>`
     (Supabase's default link only works in the browser that asked; the app copes, but this one works anywhere.)
   - Switch on the **security notification** emails for email and phone changes (Live too).
8. Project Settings → Vault: the migrations create `cricsplit_cron_key`. Copy its value into Vercel as `CRON_SECRET` (below).
   Each project has its own: Beta's goes to Preview/`beta`, Live's to Production.

### Vercel (project cricsplit)
1. Settings → Domains → Add `beta.cricsplit.com` → connect it to **Preview**, Git branch **`beta`**. Add the DNS record Vercel shows where cricsplit.com's DNS is managed (usually a `CNAME beta → cname.vercel-dns.com`).
2. Settings → Deployment Protection → **Vercel Authentication: off**. (Otherwise Supabase can't reach the login-code endpoint and Beta logins fail. The app has its own login.)
3. Settings → Environment Variables. Add each one for **Preview** only, branch **`beta`**. Mark secret ones as Sensitive. Never change the Production values.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_APP_ENV` | `beta` |
| `NEXT_PUBLIC_APP_URL` | `https://beta.cricsplit.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | Beta project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Beta anon / publishable key |
| `SEND_SMS_HOOK_SECRET` | Beta hook secret (Sensitive) |
| `WHATSAPP_ACCESS_TOKEN` | same as Live (Sensitive) |
| `WHATSAPP_PHONE_NUMBER_ID` | same as Live |
| `WHATSAPP_OTP_TEMPLATE` | `cricsplit_login` |
| `NEXT_PUBLIC_WHATSAPP_OTP` | `on` |
| `NEXT_PUBLIC_GOOGLE_LOGIN` | `off` |
| `NEXT_PUBLIC_EMAIL_VERIFY` | `on` (shows the Email row in Profile) |
| `NEXT_PUBLIC_SENTRY_DSN` | same as Live |
| `CRON_SECRET` | Beta's Vault secret `cricsplit_cron_key` (Sensitive). Also the server key for number-change email links and the WhatsApp code sender's check |
| `RESEND_API_KEY` | Resend key "CricSplit app (Vercel)", sending only (Sensitive). Also set for Production |
| `WHATSAPP_ACCOUNT_NOTICE` | `on` (Meta approved `cricsplit_account_changed`, 23 Nov). Also set for Production |
| `WHATSAPP_ADMIN_TEAM_REQUEST` | `on` once Meta approves `cricsplit_admin_team_request` (1 Jan 2027: the admin's WhatsApp about a new team request; the email needs no switch). Also set for Production |
| `WHATSAPP_MATCH_DUE` | `on` once Meta approves `cricsplit_match_due` (paying by QR, 28 Nov). Also set for Production. Needs `CRON_SECRET` (signs the QR image links) and `NEXT_PUBLIC_APP_URL` (the https address Meta downloads the QR from) |

Optional: `EMAIL_FROM` (default `CricSplit <hello@cricsplit.com>`).

4. Deployments → the latest `beta` deployment → Redeploy. Pick the one labelled branch **`beta`** (Preview); a redeploy of a
   `main` deployment doesn't change beta.cricsplit.com. Settings starting `NEXT_PUBLIC_` only apply after a redeploy.

### First login and test data
1. Open beta.cricsplit.com, log in with your own number (the WhatsApp code arrives as usual), finish the welcome step.
2. Supabase **Beta** project → SQL Editor → paste all of `supabase/beta/beta_seed.sql` → Run.
   You become admin of Beta, and "Sky Hawks (Beta)" appears with 10 test players and 3 matches (settled, collecting, draft).
   The script refuses to run if the project has more than one login, so it can't touch Live by mistake.

Free Supabase projects pause after 7 days without use. If Beta says it's paused, open the project in Supabase and click **Restore**.

## Cleaning Live (done once, before the first real match)

Keeps only the admin account. Deletes every team, match, cost, payment, hand-over, every other player and login, and the activity log.

1. GitHub → Actions → Nightly backup → **Run workflow** (a fresh copy, just in case).
2. Supabase **Live** → Storage → empty the `avatars` and `team-logos` buckets (select all → Delete).
3. SQL Editor → run `supabase/live/cleanup_1_preview.sql`. Check: "You (kept)" is you, and "Admins found" is 1.
4. SQL Editor → run `supabase/live/cleanup_2_run.sql`. The result should show 1 profile, 1 login and 0 everything else.
   It stops without deleting anything if there isn't exactly one admin.
5. In the app: upload your profile photo again, create your team, add your players.
