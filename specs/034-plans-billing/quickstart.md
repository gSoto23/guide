# Quickstart: Plans per property (034a)

Local only, with the repo's test setup (never the founder's database). See
[contracts/plans-api.md](contracts/plans-api.md) and [data-model.md](data-model.md).

1. Build the packages and run the migration in the test database (the integration setup does it).
2. API integration: `cd apps/api && pnpm exec vitest run -c vitest.integration.config.ts
   test/integration/plans.test.ts test/integration/property-limit.test.ts
   test/integration/admin-accounts.test.ts test/integration/plans-per-property-db.test.ts`.
   Expect: the cap follows the mix; a third Free house is refused by the API and by the database;
   a host cannot change a house's plan; A7 saves log once and refuse a stale page.
3. Worker integration: `cd apps/worker && pnpm exec vitest run -c vitest.integration.config.ts
   test/integration/plan-limits.test.ts test/integration/plan-usage-tick.test.ts
   test/integration/csv-jobs.test.ts`. Expect: the 151st reply of a 1 Free + 1 Pro account is held
   with `monthly_limit`.
4. Portal: `cd apps/portal && pnpm exec vitest run test/plan-helpers.test.ts
   test/account-forms.test.ts test/public-helpers.test.ts`.
5. e2e: `admin-accounts`, `plan-us1`, `plan-us4`, `public-pages`, `settings` with axe at 390 and
   1280 px.
