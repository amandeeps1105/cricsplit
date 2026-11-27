#!/usr/bin/env bash
# Backup restore test (security round, group 4): restores a nightly backup (public.dump +
# auth.dump, see .github/workflows/backup.yml) into a brand-new, throwaway database and
# checks that everything came back. Never touches the live project.
#
# Usage: PGHOST=... PGPORT=... PGUSER=... bash restore_check.sh <folder with public.dump and auth.dump>
# Prints a short Markdown report and exits non-zero if the restore or a check fails.
set -euo pipefail
DIR="$1"
DB="${RESTORE_DB:-cricsplit_restore_test}"
HERE="$(cd "$(dirname "$0")" && pwd)"
export PGOPTIONS="-c client_min_messages=warning"
q() { psql -X -q -At -v ON_ERROR_STOP=1 -d "$DB" "$@"; }

psql -X -q -d postgres -c "drop database if exists $DB with (force)" -c "create database $DB" >/dev/null
# The parts of Supabase the app relies on (roles, auth, extensions, vault, storage), as in the database tests.
q -f "$HERE/../tests/supabase_shim.sql" >/dev/null

# The logins. The real auth tables have more columns than the stand-in: add every column the backup
# has (as text; the ones the app uses keep their real types), and the identities table.
copies="$(pg_restore -f - --data-only "$DIR/auth.dump" | grep -E '^COPY auth\.(users|identities) ' || true)"
q -c "create table if not exists auth.identities (id text)" >/dev/null
while IFS= read -r line; do
  [ -z "$line" ] && continue
  table="$(echo "$line" | sed -E 's/^COPY auth\.([a-z_]+) .*/\1/')"
  cols="$(echo "$line" | sed -E 's/^COPY [^(]*\((.*)\) FROM stdin;$/\1/')"
  IFS=',' read -ra arr <<< "$cols"
  for c in "${arr[@]}"; do
    c="$(echo "$c" | xargs)"
    q -c "alter table auth.$table add column if not exists $c text" >/dev/null
  done
done <<< "$copies"
# The stand-in's own rules (not null, defaults) don't apply to real rows.
q -c "do \$\$ declare r record; begin
  for r in select table_name, column_name from information_schema.columns
           where table_schema = 'auth' and table_name in ('users', 'identities') and is_nullable = 'NO' and column_name <> 'id'
  loop execute format('alter table auth.%I alter column %I drop not null', r.table_name, r.column_name); end loop;
end \$\$" >/dev/null
pg_restore --no-owner --data-only --exit-on-error --dbname "$DB" "$DIR/auth.dump"

# The app: every table, function, rule and row of the public schema.
# (The backup creates the public schema itself.)
q -c "drop schema public cascade" >/dev/null
restore_log="$(mktemp)"
if ! pg_restore --no-owner --no-privileges --exit-on-error --dbname "$DB" "$DIR/public.dump" 2>"$restore_log"; then
  echo "### Restore test: FAILED"
  echo
  echo "The app data didn't restore:"
  echo '```'
  tail -20 "$restore_log"
  echo '```'
  exit 1
fi

# What came back: rows per table, plus checks that the pieces still fit together.
counts="$(q -F ' | ' -c "
  select c.relname, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' order by 1")"
fail=0
check() { # check <label> <sql returning true when fine>
  if [ "$(q -c "$2")" = "t" ]; then echo "- OK: $1"; else echo "- **FAILED: $1**"; fail=1; fi
}
report="$(
  check "logins came back (auth.users has rows)" "select count(*) > 0 from auth.users"
  check "players came back" "select count(*) > 0 from public.profiles"
  check "every registered player's login is there" "select not exists (select 1 from public.profiles p where p.auth_user_id is not null and not exists (select 1 from auth.users u where u.id = p.auth_user_id))"
  check "teams came back, each with its captain" "select count(*) > 0 and bool_and(exists (select 1 from public.profiles p where p.id = t.captain_id)) from public.teams t"
  check "matches, costs and payments are readable" "select (select count(*) from public.matches) >= 0 and (select count(*) from public.expenses) >= 0 and (select count(*) from public.payments) >= 0"
  check "every team's balances can be worked out (who owes what)" "select count(*) = (select count(*) from public.teams) from public.teams t cross join lateral (select count(*) from public.balances_for(t.id, null)) b"
  check "the app's rules came back (database functions)" "select count(*) > 100 from pg_proc where pronamespace = 'public'::regnamespace"
  check "the access rules came back (row-level security)" "select count(*) > 10 from pg_policies where schemaname = 'public'"
)"

if echo "$report" | grep -q "FAILED:"; then fail=1; fi
echo "### Restore test: $([ $fail = 0 ] && echo "passed" || echo "FAILED")"
echo
echo "Restored into a throwaway database; the live project wasn't touched."
echo
echo "$report"
echo
echo "| Table | Rows |"
echo "| --- | --- |"
echo "$counts" | sed -E 's/^/| /; s/$/ |/'
psql -X -q -d postgres -c "drop database if exists $DB with (force)" >/dev/null
exit $fail
