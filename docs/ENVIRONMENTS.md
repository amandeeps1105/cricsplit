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
   - **Google**: off. **Email**: may stay as default.
   - Optional, to log in as test players: under Phone, **Test phone numbers and OTPs**:
     `919000000011=123456,919000000012=123456` (and so on up to `919000000020`).
4. Authentication → URL Configuration: Site URL `https://beta.cricsplit.com`; Redirect URLs `https://beta.cricsplit.com/**`.
5. Authentication → Hooks → **Send SMS hook** → HTTPS → URL `https://beta.cricsplit.com/api/auth/send-sms` → generate a secret → copy it (it starts with `v1,whsec_`) straight into Vercel as `SEND_SMS_HOOK_SECRET` (below).
6. Project Settings → API: copy the **Project URL** and the **anon / publishable key** for Vercel.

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
| `NEXT_PUBLIC_EMAIL_VERIFY` | `off` |
| `NEXT_PUBLIC_SENTRY_DSN` | same as Live |

4. Deployments → the latest `beta` deployment → Redeploy.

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
