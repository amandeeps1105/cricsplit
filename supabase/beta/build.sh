#!/usr/bin/env bash
# Builds beta_setup.sql: every migration in order, for a brand-new Supabase project.
set -euo pipefail
cd "$(dirname "$0")"
{
  echo "-- CricSplit BETA: full database setup for a brand-new, empty Supabase project."
  echo "-- Run once, in the Beta project's SQL Editor. Never run this on the live project."
  echo "-- Generated from supabase/migrations by supabase/beta/build.sh."
  echo
  for f in ../migrations/*.sql; do echo "-- ===== $(basename "$f") ====="; cat "$f"; echo; done
} > beta_setup.sql
echo "beta_setup.sql rebuilt ($(wc -c < beta_setup.sql) bytes)"
