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

## Staging result (2026-12-09, T096)

- `deploy.yml` run 48222568076: SST deploy and migrations green («Migrations applied», exit 0).
- Without sign-in: the 7 removed portal routes tried answer 307 to their FR-012 page; the guide's
  `/explore` and its subpaths answer 302 to the guide home; service worker v2; `/api/health` 200.
- Signed in (demo workspace): Propiedades, Casa Brisa's page and its guide editor open; the menu
  has no Bandeja, Explore or Contenido compartido; the guest guide's tabs are Inicio, Extras and
  Preguntar; an unanswerable question gets the "write to your host through the booking platform"
  reply; the extras page says nothing is charged in the guide and the host's request list has no
  payment fields.
- Worker log (task 518c6a93): one «Removed retired queues» line at 03:43:24Z listing the 11
  retired queues, then «Guidesk worker started»; no Explore, PMS or copilot job lines and no
  errors afterwards. The old task's pg-boss errors before its SIGTERM are the rolling deploy.
- Not run on staging: submitting an extra from a stay link, because the stay link needs the
  founder's emailed step-up code. The founder chose to close with the evidence above; e2e
  `extras-us2` («guests request extras», green on main) covers that step.
- Demo data added: one synthetic stay on Casa Brisa (guest Lucía, 2 guests, 9–12 Dec, direct),
  created through the portal like a host would. It stays as demo data.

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
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48214346109, 9f333ff) | 50 | 0.23 | Failed: clarifying 0%, answerable 90.9%, mandatory escalations 90%; fixed in T105 (research R17) |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 30 | 0.35 | Passed |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | about 0.46 (the suite printed no cost then; the same cases cost 0.46 in the next run) | Failed on its baseline, not on 025: fixed by PR #65, merged first |
| 2026-12-09 | guide | `claude-opus-5-5` (CI run 48218965151, PR #65) | 106 | 0.46 | Passed: drafting placement 95.7%, no invented facts, no translation issues |
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48221147488, 2cb9206, the merged head) | 50 | 0.23 | Passed: answerable 100%, mandatory escalations 100%, clarifying 100%, codes and injection 100% |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 30 | 0.35 | Passed |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | 0.47 | Passed: no invented facts, no translation issues |

The integration's total budget is USD 20; the founder is notified before it passes USD 15.
Integration total after spec 025: about USD 2.55 (2.09 printed, 0.46 estimated).

The founder added the `ANTHROPIC_API_KEY` repository secret on 2026-12-09, so the real-model run
(T035) was the `evals-agent` CI job on pull request #63; it prints the run's cost on its last
summary line. That pull request also changed `packages/integrations/package.json`, which the path
filter counts for every suite, so the extraction and guide suites ran on the real model too.
