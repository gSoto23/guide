#!/usr/bin/env bash
# Lighthouse on the host's signed-in pages with real data, as a host sees them (spec 042): the API
# on a freshly migrated and seeded database, with synthetic accounts only.
#
# It migrates and seeds whatever database DATABASE_URL names, so that must be a throwaway one made
# for this run (CI's service, or a test container), never a database with data anyone needs.
#
# Needs PostgreSQL and Mailpit running, and the API, the worker, the database package and the
# portal built, the portal with API_PROXY_URL set to API_URL: its /api rewrite and its server read
# go straight to the API, as on staging they go to the portal's own address. The URLs, the seed and
# the session cookie are in scripts/perf-signed-in.mjs, which hands the cookie to
# scripts/perf-signed-in-cookie.cjs; the budgets are in lighthouserc.signed-in.json.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
: "${DATABASE_URL:?}" "${PORTAL_URL:?}" "${API_URL:?}" "${MAILPIT_URL:?}"
# The Chrome to measure with. Lighthouse CI launches it through puppeteer-core for the cookie
# script, and finds no browser of its own (CI sets Playwright's Chrome for Testing).
: "${CHROME_PATH:?}"
logs="$root/.lighthouseci-signed-in/logs"
mkdir -p "$logs"

pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT

for url in "$API_URL/api/health" "$PORTAL_URL/api/health"; do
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
