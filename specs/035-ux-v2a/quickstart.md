# Quickstart: checking UX V2a (035)

Run from the repo root with the local test database (never the shared one).

1. Fast gates: `pnpm typecheck`, `pnpm lint`, `pnpm knip`, prettier on the branch's files, and the
   `packages/i18n` tests (the catalogs change).
2. Unit and integration tests for the changed areas:
   - `packages/domain`: `plans`, `guides/limits`, `properties/limits`, `questions/key`.
   - `apps/api` integration: `admin-businesses`, `admin-accounts`, `admin-collections`,
     `admin-payouts`, `questions`, `plans`.
   - `apps/worker` integration: `assistant-pipeline` (the month edge), `plan-usage-tick`.
   - `apps/portal`: component tests (row menu, stat tile, money, page header, chart, questions).
3. Build the portal and run `pnpm bundle:check` in `apps/portal`.
4. e2e: `layout-sweep`, `a11y`, `host-questions`, `admin-businesses`, `admin-summary`,
   `admin-collections`, `admin-payouts`, `admin-accounts`, `plan-us4`, `analytics`, `earnings`,
   `host-home`, `brand-shell`, `desktop-layout`, and the guide editor and share specs that click
   moved actions.

Expected results, by the spec:

- Comercios with the box unticked lists and counts only real businesses; ticked, both match the
  list (SC-003).
- Preguntas shows a seeded repeated question as one row «N veces · M casas»; answering it adds the
  answer to each house's block of the chosen kind (US5).
- Ajustes › Plan says «Se renuevan el 1 de enero» in December (US6).
- The layout sweep passes at 390, 1280 and 1440 px (SC-001, SC-002).
