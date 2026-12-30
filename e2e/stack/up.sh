#!/usr/bin/env bash
# Starts a private copy of CricSplit for the end-to-end tests:
#   fresh database (all migrations + test data) -> PostgREST -> fake Supabase gateway -> the app.
# Usage: bash e2e/stack/up.sh [--no-build]
# Needs: Postgres reachable via PGHOST/PGPORT/PGUSER(/PGPASSWORD), psql, node, and a
# PostgREST binary (POSTGREST_BIN, or `postgrest` on PATH).
set -euo pipefail
export PGOPTIONS="-c client_min_messages=warning"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
RUN="$ROOT/e2e/.run"
DB="${E2E_DB:-cricsplit_e2e}"
APP_PORT="${E2E_APP_PORT:-3100}"
POSTGREST_BIN="${POSTGREST_BIN:-postgrest}"
mkdir -p "$RUN"
eval "$(node "$ROOT/e2e/stack/keys.mjs")"

echo "== stopping anything from a previous run"
for f in postgrest gateway app; do
  [ -f "$RUN/$f.pid" ] && kill "$(cat "$RUN/$f.pid")" 2>/dev/null || true
  rm -f "$RUN/$f.pid"
done
# Free the ports even if a server outlived its pid file.
for port in "${E2E_APP_PORT:-3100}" 3001 54321; do
  fuser -k -n tcp "$port" >/dev/null 2>&1 || true
done
sleep 1
rm -rf "$RUN/storage"; mkdir -p "$RUN/storage"

# Remember the connection for the tests (they check and set up data with psql).
printf 'PGHOST=%s\nPGPORT=%s\nPGUSER=%s\nPGPASSWORD=%s\nE2E_DB=%s\n' "${PGHOST:-}" "${PGPORT:-}" "${PGUSER:-}" "${PGPASSWORD:-}" "$DB" > "$RUN/pg.env"

echo "== fresh database $DB"
psql -q -d postgres -c "drop database if exists $DB with (force)" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$ROOT/supabase/tests/supabase_shim.sql"
psql -q -d "$DB" -c "do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login password 'authenticator' noinherit; end if;
end \$\$; grant anon, authenticated, service_role to authenticator;"
for f in "$ROOT"/supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$ROOT/e2e/stack/seed.sql" >/dev/null

echo "== PostgREST"
cat > "$RUN/postgrest.conf" <<CONF
db-uri = "postgres://authenticator:authenticator@${PGHOST:-localhost}:${PGPORT:-5432}/$DB"
db-schemas = "public"
db-anon-role = "anon"
server-port = 3001
jwt-secret = "$E2E_JWT_SECRET"
CONF
"$POSTGREST_BIN" "$RUN/postgrest.conf" > "$RUN/postgrest.log" 2>&1 & echo $! > "$RUN/postgrest.pid"

echo "== gateway"
E2E_STORAGE_DIR="$RUN/storage" node "$ROOT/e2e/stack/gateway.cjs" > "$RUN/gateway.log" 2>&1 & echo $! > "$RUN/gateway.pid"

export NEXT_PUBLIC_SUPABASE_URL="http://localhost:54321"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="$E2E_ANON_KEY"
export NEXT_PUBLIC_APP_URL="http://localhost:$APP_PORT"
export NEXT_PUBLIC_GOOGLE_LOGIN=off
export NEXT_PUBLIC_WHATSAPP_OTP=on
export NEXT_PUBLIC_EMAIL_VERIFY=on
# Account-safety emails go to the fake gateway (tests read the links there); the
# server key is the test database's own.
export RESEND_API_KEY=e2e-only
export RESEND_API_URL="http://localhost:54321/resend/emails"
# WhatsApp delivery reports are signed with this (the webhook test signs its own).
export WHATSAPP_APP_SECRET=e2e-only-app-secret
# The "match finalized" QR message runs (and is logged as skipped: WhatsApp isn't set up here).
export WHATSAPP_MATCH_DUE=on
export CRON_SECRET="$(psql -tA -d "$DB" -c "select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key'")"
cd "$ROOT"
if [ "${1:-}" != "--no-build" ]; then
  echo "== building the app (test settings)"
  npx next build > "$RUN/build.log" 2>&1 || { tail -40 "$RUN/build.log"; exit 1; }
fi
echo "== app on :$APP_PORT"
# Keep idle connections open, as Vercel does. By default Next closes them after 5 seconds, and Safari then sends the next tap
# down a closed line: the tap is lost ("network connection was lost"), which failed Safari tests at random (Dec 2026).
npx next start -p "$APP_PORT" --keepAliveTimeout 120000 > "$RUN/app.log" 2>&1 & echo $! > "$RUN/app.pid"

for i in $(seq 1 60); do
  if curl -sf -o /dev/null "http://localhost:$APP_PORT/login" && curl -sf -o /dev/null "http://localhost:54321/rest/v1/"; then
    echo "== ready: http://localhost:$APP_PORT"; exit 0
  fi
  sleep 1
done
echo "stack did not start"; tail -20 "$RUN"/*.log; exit 1
