# Database backups

Every night at 02:00 India time, GitHub makes a backup of the live CricSplit
database (`.github/workflows/backup.yml`) and keeps it for 30 days.

- What's in it: all app data (teams, players, matches, costs, payments, Form,
  the audit log) and the logins they link to (`auth.users`, `auth.identities`).
- It is encrypted with AES-256 before it leaves GitHub's machine. Only someone
  with the backup passphrase can open it.
- UPI IDs stay encrypted inside the backup too. They can only be read again in
  the same Supabase project (its encryption key never leaves Supabase).

## One-time setup

1. Supabase -> your project -> **Connect** -> **Session pooler**: copy the
   connection string and put your database password in it.
2. Make a passphrase of 40+ random characters in your password manager. Save it
   there. Without it the backups can't be opened, and nobody can recover it.
3. GitHub -> the repository -> **Settings -> Secrets and variables -> Actions ->
   New repository secret**. Add both:
   - `SUPABASE_DB_URL`: the connection string from step 1
   - `BACKUP_PASSPHRASE`: the passphrase from step 2
4. GitHub -> **Actions -> Nightly backup -> Run workflow** to make the first
   backup now. It should finish green in about a minute.

Never paste these values anywhere else (chat, email, code).

## Restoring (only if something has gone wrong)

1. GitHub -> **Actions -> Nightly backup** -> open the run from the day you want
   -> download the `cricsplit-YYYY-MM-DD` file and unzip it.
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
