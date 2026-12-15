#!/usr/bin/env bash
# Runs the layout-sensitive e2e specs with Chromium on Linux, as the CI `e2e` job does, while the
# stack runs on this machine as for scripts/e2e-ci.sh.
#
# Text wraps differently on macOS: on #104 «check-in» split at its hyphen on CI's Ubuntu runner
# only. So the browser runs in the Playwright image that matches the installed @playwright/test
# (Ubuntu, with the font packages `playwright install --with-deps` puts on the CI runner), and the
# specs and the stack stay here. The browser reaches this machine's localhost and 127.0.0.1
# through Playwright's exposeNetwork, so every URL stays as scripts/e2e-ci.sh expects. The image
# runs the playwright-core server from node_modules, read-only, so nothing is installed in it.
#
# Needs what scripts/e2e-ci.sh needs, plus a container engine (DOCKER_HOST may point at
# OrbStack's socket). The first run pulls the image (about 984 MB compressed for arm64, 1 GB for
# amd64) and builds the font layer below, and the engine keeps both cached. E2E_SPECS overrides the specs;
# E2E_BROWSER_PORT (default 3900) is the browser server's port on 127.0.0.1;
# E2E_BROWSER_PLATFORM (for example linux/amd64, CI's) overrides the image's platform.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

core=$(node -p "require('path').dirname(require.resolve('playwright-core/package.json', { paths: [require('path').dirname(require.resolve('@playwright/test/package.json', { paths: ['e2e'] }))] }))")
version=$(node -p "require('$core/package.json').version")
base="mcr.microsoft.com/playwright:v$version-noble"
# CI's runner resolves the pages' system font stack (system-ui, sans-serif, Roboto) to DejaVu Sans,
# which the Playwright image lacks; this local image adds Ubuntu's fonts-dejavu-core (about 1 MB)
# once, so text wraps with CI's metrics.
image="guidesk-e2e-browser:v$version"
port="${E2E_BROWSER_PORT:-3900}"
name="guidesk-e2e-browser-$port"
platform=()
if [ -n "${E2E_BROWSER_PLATFORM:-}" ]; then platform=(--platform "$E2E_BROWSER_PLATFORM"); fi

cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

if ! docker image inspect "$image" >/dev/null 2>&1; then
  docker build -q -t "$image" ${platform[@]+"${platform[@]}"} - >/dev/null <<DOCKERFILE
FROM $base
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*
DOCKERFILE
fi
# The base image by digest, so a re-tagged image shows up in the log.
echo "Browser image: $(docker image inspect --format '{{index .RepoDigests 0}}' "$base")"

# The `+` form keeps an empty array working under `set -u` in macOS's bash 3.2.
docker run -d --rm --init --ipc=host --name "$name" ${platform[@]+"${platform[@]}"} \
  -p "127.0.0.1:$port:3000" \
  -v "$core:/opt/playwright-core:ro" \
  "$image" node /opt/playwright-core/cli.js run-server --port 3000 --host 0.0.0.0 >/dev/null

for _ in $(seq 1 60); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/")" != "000" ]; then break; fi
  sleep 1
done
if [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/")" = "000" ]; then
  echo "::error::The browser server in $image did not start; its log follows."
  docker logs "$name" 2>&1 | tail -30
  exit 1
fi

# The same lines as the CI e2e job's «Fonts» step, to compare the two.
docker exec "$name" sh -c 'for family in system-ui sans-serif Roboto Arial; do echo "$family -> $(fc-match "$family")"; done'

export PW_TEST_CONNECT_WS_ENDPOINT="ws://127.0.0.1:$port/"
export PW_TEST_CONNECT_EXPOSE_NETWORK="<loopback>"
export E2E_SPECS="${E2E_SPECS:-e2e/specs/brand-shell.spec.ts e2e/specs/desktop-layout.spec.ts e2e/specs/a11y.spec.ts}"
scripts/e2e-ci.sh
