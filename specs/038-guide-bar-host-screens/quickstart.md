# Quickstart: 038

1. `pnpm install` and the repo's test database, as in `docs/architecture/development.md`.
2. API: `pnpm --filter @guidesk/api test:integration test/integration/home.test.ts` (tasks, roles,
   time zones, 300 houses), `home.perf.test.ts`, `stay-links.test.ts`, `guest-benefits.test.ts`,
   `sessions.test.ts`.
3. Units: `pnpm --filter @guidesk/domain test`, `@guidesk/portal`, `@guidesk/guide`,
   `@guidesk/guest-ui`.
4. Browser: `guide-desktop`, `guide-v2`, `benefits-guide`, `benefits-points`, `host-home`,
   `host-fixes`, `guest-us1` to `guest-us6`, `analytics`, `settings*`, `layout-sweep` and `a11y`.
5. By eye: the six approved pictures against the same screens at 375 and 1440 px, and the guide at
   320 and 1024 px.
