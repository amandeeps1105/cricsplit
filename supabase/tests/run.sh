#!/usr/bin/env bash
# Runs the schema + permission tests against a throwaway database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres npm run db:test
set -euo pipefail
cd "$(dirname "$0")"
DB=cricsplit_test
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase_shim.sql
for f in ../migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d $DB -f "$f"; done
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f permissions_test.sql -o /dev/null
echo "All database tests passed."
