#!/usr/bin/env bash
# Lighthouse on the host's signed-in pages with real data, as a host sees them (spec 042): the API
# on a freshly migrated and seeded database, with synthetic accounts only.
#
# Needs PostgreSQL and Mailpit running, and the API, the worker, the database package and the
# portal built, the portal with API_PROXY_URL set to a free port: scripts/perf-signed-in.mjs serves
# it as a relay to API_URL that adds the host's session cookie. The URLs, the seed and the relay
# are in that script; the budgets are in lighthouserc.signed-in.json.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
: "${DATABASE_URL:?}" "${PORTAL_URL:?}" "${API_URL:?}" "${API_PROXY_URL:?}" "${MAILPIT_URL:?}"
logs="$root/.lighthouseci-signed-in/logs"
mkdir -p "$logs"

pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT

for url in "$API_URL/api/health" "$API_PROXY_URL/api/health" "$PORTAL_URL/api/health"; do
  if curl -s -o /dev/null --max-time 2 "$url"; then
    echo "::error::Something already answers on $url; stop it or choose another port."
    exit 1
  fi
done

pnpm --filter @guidesk/db migrate

api_port=$(node -e 'console.log(new URL(process.env.API_URL).port || 80)')
# NODE_ENV=test turns off Better Auth's per-address limits; every sign-in here comes from one address.
(cd apps/api && PORT="$api_port" NODE_ENV=test exec node --enable-source-maps dist/main.js) \
  >"$logs/api.log" 2>&1 &
pids+=($!)
(cd apps/worker && exec node --enable-source-maps dist/main.js) >"$logs/worker.log" 2>&1 &
pids+=($!)

for _ in $(seq 1 120); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "$API_URL/api/health")" = "200" ]; then break; fi
  sleep 1
done

node scripts/perf-signed-in.mjs
