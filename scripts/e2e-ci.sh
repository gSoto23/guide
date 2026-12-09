#!/usr/bin/env bash
# Runs the Playwright suite against the whole local stack, as the CI `e2e` job does.
#
# Needs PostgreSQL and Mailpit running, `pnpm install`, and `pnpm build` with API_PROXY_URL set
# (Next.js fixes its rewrites at build time). Every port and URL comes from the environment, so it
# can run beside a developer's own stack; see the e2e job in .github/workflows/ci.yml for the full
# list. It migrates the database, starts the API, worker, guide and portal from their builds, then
# runs each spec file on its own with the sign-in and rate-limit counters cleared in between,
# because every request comes from one address. Set E2E_SPECS to run a subset.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
: "${DATABASE_URL:?}" "${PORTAL_URL:?}" "${GUIDE_URL:?}" "${API_PROXY_URL:?}" "${MAILPIT_URL:?}"
logs="$root/e2e/test-results/logs"
mkdir -p "$logs"

pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT

wait_for() { # url, name: waits up to 2 minutes for any HTTP answer
  for _ in $(seq 1 120); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' "$1")" != "000" ]; then return 0; fi
    sleep 1
  done
  echo "::error::$2 did not start; its log follows."
  tail -50 "$logs/$2.log"
  exit 1
}

# A server left running on one of these ports (an earlier local run, a dev stack) would answer
# wait_for, and the specs would test its build instead of this one.
for url in "$API_PROXY_URL/api/health" "$GUIDE_URL/" "$PORTAL_URL/api/health"; do
  if curl -s -o /dev/null --max-time 2 "$url"; then
    echo "::error::Something already answers on $url; stop it or choose another port."
    exit 1
  fi
done

pnpm --filter @guidesk/db migrate

# The iCal fixture server's test certificates (e2e/.certs), created before the API and the worker
# read the certificate authority file. The calendar spec starts its own server with them.
node e2e/helpers/ical-server.ts >"$logs/ical.log" 2>&1 &
ical=$!
for _ in $(seq 1 30); do grep -q SANDBOX_TEST_CA_FILE "$logs/ical.log" && break; sleep 1; done
kill "$ical"
export SANDBOX_TEST_ALLOW_HOST=localhost SANDBOX_TEST_CA_FILE="$root/e2e/.certs/ca.crt"

# NODE_ENV=test turns off Better Auth's per-address limits, which every spec shares here.
(cd apps/api && NODE_ENV=test exec node --enable-source-maps dist/main.js) >"$logs/api.log" 2>&1 &
pids+=($!)
start_worker() {
  (cd apps/worker && exec node --enable-source-maps dist/main.js) >>"$logs/worker.log" 2>&1 &
  worker=$!
  pids+=("$worker")
}
start_worker
(cd apps/guide && exec node --enable-source-maps dist/server.js) >"$logs/guide.log" 2>&1 &
pids+=($!)
portal_port=$(node -e 'console.log(new URL(process.env.PORTAL_URL).port || 80)')
# The package's own next binary, not `pnpm exec`: pnpm does not stop the server it started when
# cleanup kills it, so the server would outlive the run.
(cd apps/portal && exec node_modules/.bin/next start --port "$portal_port") >"$logs/portal.log" 2>&1 &
pids+=($!)

wait_for "$API_PROXY_URL/api/health" api
wait_for "$GUIDE_URL/" guide
wait_for "$PORTAL_URL/api/health" portal

reset() {
  (cd packages/db && node -e '
    const { Client } = require("pg");
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    client
      .connect()
      .then(() => client.query("TRUNCATE rate_limit, rate_limit_bucket"))
      .then(() => client.end())
      .catch((error) => { console.error(error.message); process.exit(1); });
  ')
  curl -fsS -X DELETE "$MAILPIT_URL/api/v1/messages" >/dev/null
}

failed=()
run_spec() {
  local name
  name=$(basename "$1" .spec.ts)
  reset
  echo "::group::$name"
  if ! (cd e2e && pnpm exec playwright test "specs/$name.spec.ts" --workers=1 --output "test-results/$name"); then
    failed+=("$name")
  fi
  echo "::endgroup::"
}

# Explore (feature 009) shows the experiences that the worker's start-up refresh loads for the
# towns of published guides. A fresh database has none when the worker starts, so the specs that
# open Explore run last, after a worker restart, once earlier specs have published guides there.
late='/(explore-[^/]*|a11y)\.spec\.ts$'
specs=(${E2E_SPECS:-e2e/specs/*.spec.ts})
for spec in "${specs[@]}"; do
  if ! [[ "$spec" =~ $late ]]; then run_spec "$spec"; fi
done
kill "$worker"
wait "$worker" 2>/dev/null || true
start_worker
sleep 10
for spec in "${specs[@]}"; do
  if [[ "$spec" =~ $late ]]; then run_spec "$spec"; fi
done

if [ "${#failed[@]}" -gt 0 ]; then
  echo "::error::End-to-end specs failed: ${failed[*]}"
  exit 1
fi
echo "All end-to-end specs passed."
