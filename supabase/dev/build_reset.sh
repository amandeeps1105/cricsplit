#!/usr/bin/env bash
# Rebuilds reset_and_apply.sql: drop everything, apply every migration in order,
# then recreate profiles for existing logins. Development use only.
set -euo pipefail
cd "$(dirname "$0")"
{ cat _reset_head.sql; for f in ../migrations/*.sql; do cat "$f"; echo; done; cat _reset_tail.sql; } > reset_and_apply.sql
echo "reset_and_apply.sql rebuilt"
