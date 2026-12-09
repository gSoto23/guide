# Quickstart: verifying the simplification

## Local

Prerequisites: Docker running, `docker compose up -d` (PostgreSQL on 55432, Mailpit), dependencies
installed (`pnpm install`), never the PostgreSQL on 5432.

1. `pnpm lint && pnpm typecheck && pnpm test && pnpm test:integration` pass.
2. `pnpm knip` passes (the gate from the auditor's quality-gates pull request).
3. `pnpm --filter @guidesk/db migrate` applies 0041 on the local database, then `pnpm lint:rls`
   passes.
4. `EVAL_LLM=fake pnpm --filter @guidesk/evals-agent eval` runs every case without errors.
5. Search: `git grep -n -i -E 'copilot|viator|civitatis|beds24|hostex|takeover|taken_over|quiet.?hours|platform_fee|payout_account|shared-content'`
   finds only old specs, applied migrations, change logs and docs that mark the features removed.
6. Start the stack (`preview_start dev`), wait for a stable `/api/health`, then run the e2e specs
   touched by 025 with `--workers=1` (see `tasks.md`).
7. Open `/es/inbox`, `/es/settings/payouts`, `/es/properties/{id}/explore`, `/es/shared-content`
   and a guide's `/es/explore`: each redirects to its FR-012 target.
8. In the fixture guide, ask the chat about something the guide lacks: the reply sends you to the
   booking platform and the question appears under Analítica › Preguntas sin respuesta.

## Staging (after merge)

1. The `deploy.yml` run is green (SST deploy, then migrations).
2. Smoke test with the demo workspace (synthetic data): sign in, see Propiedades, open a property
   and its guide; open the demo guide, ask an unanswerable question, ask for an extra (no payment
   step), check that `/explore` redirects.
3. The worker log shows the retired queues removed once and no Explore or PMS cron runs.

## Baseline (main before 025)

- Portal first-load JS (T003, `apps/portal/scripts/check-bundle-budget.ts`): main measured 52
  routes; after 025, 40 remain (the 12 removed routes left `bundle-budget.json`). No remaining
  route is above its main size (mean −0.3 KB gzip), and the largest is 149.8 KB of the 175 KB
  budget.
- Local checks before the pull request: the API (498 tests), worker (174) and db (81) integration
  suites, the 48 e2e specs on spare ports, and `pnpm lint:rls` on a dedicated database with 0041
  applied (the shared local database on port 55432 was left alone, since 0041 drops data).

## Paid eval log

| Date | Suite | Model | Cases | Cost (USD) | Result |
|---|---|---|---|---|---|
| 2026-12-08 | agent | fake (`EVAL_LLM=fake`) | 50 | 0.00 | Runner checked: every case runs and is scored; fake scores are not gated (ci.yml) |

The integration's total budget is USD 20; the founder is notified before it passes USD 15.
Integration total so far: USD 0.00.

The real-model run (T035) waits on an Anthropic key: neither the repository secrets nor the local
`.env` hold `ANTHROPIC_API_KEY` on 2026-12-08. Once the founder adds the repository secret, the
`evals-agent` CI job runs the real model on this pull request (the path filter matches
`evals/agent/` and `packages/domain/src/agent/`) and prints the run's cost on its last summary line.
