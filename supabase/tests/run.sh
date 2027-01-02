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
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f notifications_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f account_safety_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f app_config_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f standing_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f reports_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f pay_qr_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f last_seen_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f treasurer_upi_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f payment_proof_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f payment_doubts_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f waiver_reasons_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f advance_switch_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f approve_with_method_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f take_back_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f leftover_rupees_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f repeat_match_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f join_link_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f availability_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f safe_update_check.sql
# App split logic vs database split logic, on thousands of random cases.
NODE_NO_WARNINGS=1 node split_parity.mjs > /tmp/cricsplit_parity.sql
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f /tmp/cricsplit_parity.sql -o /dev/null
rm -f /tmp/cricsplit_parity.sql
# App grade logic vs database grade logic.
NODE_NO_WARNINGS=1 node grade_parity.mjs > /tmp/cricsplit_grade_parity.sql
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f /tmp/cricsplit_grade_parity.sql -o /dev/null
rm -f /tmp/cricsplit_grade_parity.sql
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f launch_rules_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f team_requests_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f read_rules_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f save_once_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f push_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f app_speed_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f free_number_test.sql -o /dev/null
psql -q -t -v ON_ERROR_STOP=1 -d $DB -f admin_alerts_test.sql -o /dev/null
echo "All database tests passed."
