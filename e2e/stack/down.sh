#!/usr/bin/env bash
# Stops the end-to-end test stack started by up.sh.
RUN="$(cd "$(dirname "$0")/.." && pwd)/.run"
for f in app gateway postgrest; do
  [ -f "$RUN/$f.pid" ] && kill "$(cat "$RUN/$f.pid")" 2>/dev/null || true
  rm -f "$RUN/$f.pid"
done
# Free the ports even if a server outlived its pid file.
for port in "${E2E_APP_PORT:-3100}" 3001 54321; do
  fuser -k -n tcp "$port" >/dev/null 2>&1 || true
done
sleep 1
echo "stopped"
