#!/usr/bin/env bash
# Exports the app for the browser, pointed at the local test copy (npm run e2e:up first).
set -euo pipefail
cd "$(dirname "$0")/.."
export PREVIEW_SUPABASE_URL=http://localhost:54321 PREVIEW_SITE=http://localhost:3100
PREVIEW_SUPABASE_KEY=$(cd ../e2e/stack && node -e 'import("./keys.mjs").then(m=>console.log(m.ANON_KEY))')
export PREVIEW_SUPABASE_KEY
rm -rf "${PREVIEW_DIR:-/tmp/webapp}"
EXPO_OFFLINE=1 npx expo export --platform web --output-dir "${PREVIEW_DIR:-/tmp/webapp}" > /tmp/preview-export.log 2>&1 || { tail -30 /tmp/preview-export.log; exit 1; }
echo "exported to ${PREVIEW_DIR:-/tmp/webapp}"
