# Database backups

Every night at 02:00 India time, GitHub makes a backup of the live CricSplit
database (`.github/workflows/backup.yml`) and stores it in a private Cloudflare
R2 bucket, kept for 30 days.

- What's in it: all app data (teams, players, matches, costs, payments, Form,
  the audit log) and the logins they link to (`auth.users`, `auth.identities`).
- It is encrypted with AES-256 before it leaves GitHub's machine. Only someone
  with the backup passphrase can open it.
- It is **not** kept as a GitHub artifact: the repository is public, and a
  public repository's artifacts can be downloaded by anyone with a GitHub
  account (moved to R2 on 18 Dec 2026 after the code review).
- UPI IDs stay encrypted inside the backup too. They can only be read again in
  the same Supabase project (its encryption key never leaves Supabase).

## One-time setup

1. Supabase -> your project -> **Connect** -> **Session pooler**: copy the
   connection string and put your database password in it.
2. Make a passphrase of 40+ random characters (letters and numbers) in your
   password manager. Save it there, and keep a second copy somewhere safe.
   Without it the backups can't be opened, and nobody can recover it.
3. Cloudflare -> **R2 Object Storage**:
   - **Create bucket**: name `cricsplit-backups`, location Asia-Pacific. Leave
     public access **off** (no public URL, no custom domain).
   - **Manage API tokens -> Create API token**: permission **Object Read &
     Write**, applied to `cricsplit-backups` only, no expiry. Copy the Access
     Key ID and Secret Access Key (shown once).
   - Note your **Account ID** (R2 overview page, right side).
4. GitHub -> the repository -> **Settings -> Secrets and variables -> Actions ->
   New repository secret**. Add:
   - `SUPABASE_DB_URL`: the connection string from step 1
   - `BACKUP_PASSPHRASE`: the passphrase from step 2
   - `R2_ACCOUNT_ID`, `R2_BUCKET` (`cricsplit-backups`), `R2_ACCESS_KEY_ID`,
     `R2_SECRET_ACCESS_KEY`: from step 3
5. GitHub -> **Actions -> Nightly backup -> Run workflow** to make a backup
   now. It should finish green in about a minute, and the file appears in the
   bucket under `nightly/`.

Never paste these values anywhere else (chat, email, code). Backups older than
30 days are deleted by the nightly run itself.

## Restore test (every Sunday, automatic)

GitHub also checks that the backups can really be restored (`.github/workflows/restore-test.yml`,
security round group 4). Every Sunday at 04:00 India time it takes the newest backup from R2 (and fails if
the newest is more than 2 days old, meaning the nightly backup stopped working), decrypts it on
GitHub's machine, restores it into a throwaway database that exists only for that run, and checks:
logins and players are there, every registered player's login is there, every team has its captain,
matches, costs and payments are readable, every team's balances can be worked out, and the app's
functions and access rules came back. The run's summary lists the rows per table. The live project
is never touched and nothing decrypted is kept.

Run it any time: GitHub -> **Actions -> Backup restore test -> Run workflow**. If it fails, GitHub
emails you; the summary says which check failed. The same script can be run on a PC against a
local Postgres: `bash supabase/restore-test/restore_check.sh <folder with public.dump and auth.dump>`.

## Restoring (only if something has gone wrong)

1. Cloudflare -> **R2** -> `cricsplit-backups` -> `nightly/` -> download
   `cricsplit-YYYY-MM-DD.tar.gpg` for the day you want.
2. Open it (asks for the passphrase):

   ```sh
   gpg -d cricsplit-YYYY-MM-DD.tar.gpg | tar -x
   ```

   You now have `public.dump` (app data) and `auth.dump` (logins).
3. Look before restoring: `pg_restore --list public.dump`.
4. Restore into Supabase. Best into a **new** project first to check it, then
   into the live one:

   ```sh
   pg_restore --dbname "$SUPABASE_DB_URL" --no-owner --data-only --table=users --table=identities auth.dump
   pg_restore --dbname "$SUPABASE_DB_URL" --no-owner --clean --if-exists --schema=public public.dump
   ```

   `--clean` replaces what's there now. Restoring a single table is possible too
   (`--table=payments`); ask for help before doing that on the live project.

Before restoring anything, read `docs/WHEN-THINGS-BREAK.md`: there is usually a smaller fix.
