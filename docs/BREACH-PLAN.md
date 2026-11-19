# CricSplit: what to do if data leaks

A one-page checklist for the owner (Amandeep Singh, grievance officer). Written 19 Nov 2026.
Not legal advice: have a lawyer read it once, and call one early in a real incident.

**A breach** is any time personal data (names, numbers, UPI IDs, emails, photos, payment records) is seen,
changed, lost or taken by someone who shouldn't have it. Examples: a leaked Supabase key, someone
logged into your GitHub, Vercel or Supabase account, a bug that shows one player another player's data,
a lost phone or laptop that's logged in to the admin side, the backup passphrase getting out.

## In the first hour: stop it

1. **Lock the doors.** Change the passwords of the account involved (GitHub, Vercel, Supabase, Meta,
   Google) and sign out every other session. Check two-factor login is on.
2. **Rotate keys** that may have leaked, straight in each dashboard (never paste them into a chat):
   Supabase API keys and database password, `CRON_SECRET`, the WhatsApp token and hook secret,
   `BACKUP_PASSPHRASE`, the Sentry DSN. Redeploy Vercel after changing its settings.
3. **If the app itself is leaking**, turn the app switches off (Admin, Overview), or pause the Live
   project in Supabase until it's fixed. A few hours offline is better than a leak that keeps going.
4. **Keep the evidence.** Don't delete anything. Take screenshots, save Supabase logs, the GitHub
   security log, Vercel logs and Sentry events, and write down times (IST).

## Within a day: understand it

5. Work out **what** was exposed (which data), **whose** (which players and teams), **when** it
   started and stopped, and **how**. Ask Claude to help read the logs and the audit log.
6. Write it down in one place: a dated note with the facts, the cause and what was fixed.

## Tell people

7. **Players affected:** tell them **without delay**, in plain words, on WhatsApp or by email:
   what happened and when, what data, what it could mean for them, what we've done, what they should
   do (for example, watch for fake payment requests), and who to contact (hello@cricsplit.com).
   An announcement in the app helps too, but the direct message is what counts.
8. **Data Protection Board of India** (DPDP Rules 2025, once in force): a first report without delay,
   then a full report **within 72 hours** with the facts, cause, what was done and how people were told.
9. **CERT-In** (India's cyber-security agency) asks for some cyber incidents to be reported within
   **6 hours** (incident@cert-in.org.in). Ask the lawyer whether this applies to CricSplit as an
   individual's app; if unsure, report.
10. **Service providers:** if the breach came through one of them (Supabase, Vercel, Meta, Google,
    Sentry, GitHub), report it to them too; their security teams can help.

## Afterwards

11. Fix the cause, add a test so it can't happen again, and ship it (Beta first, then Live).
12. Keep the incident note, with what was reported and when, for at least a year.
13. If anything in the privacy notice turned out wrong, update it.

## Keep ready now

- This file, and the contacts: hello@cricsplit.com, incident@cert-in.org.in, and the Data Protection
  Board's online portal (check its address when the rules come into force).
- Copies of each provider's data protection terms (Supabase, Vercel, Meta, Google, Sentry, GitHub),
  in one folder.
- Two-factor login on every account; the backup passphrase only in your password manager.
