# Phase 1 audit, 2026-12-09

Audit of `main` at `fe5dbb6`, the end of phase 1 of
[the implementation plan](../plans/commission-network-implementation.md) (phase 1 is spec 025,
simplification, merged as PR #63). It compares against [the baseline](baseline-2026-12-08.md), taken
on `21a538c`, and uses the same IDs and severities. The rules are in [standards.md](standards.md).

- **Merged since the baseline:** #60 (phase 0 documents), #59 (quality gates), #61 and #62 (the e2e
  job), #64 (the baseline's eval note), #65 (guide eval scorer) and #63 (spec 025). In all, 582
  files changed, 24,124 lines added and 36,644 removed.
- **Method:** each of the 100 baseline findings was checked again in the code on `fe5dbb6`. The
  tools in §1 were run locally or read from CI on the same tree: PR #63's head `2cb9206` has the
  same tree as `fe5dbb6`. GitHub alerts were read through the API. No AWS, no paid calls of my own,
  no production data.

## Summary

- **CI on `main` is green** (run 48222568281: verify, e2e, performance; CodeQL green). The staging
  deploy of `fe5dbb6` succeeded (run 48222568076); the T096 smoke test is with the implementer.
- **Baseline: 2 fixed, 98 open, none made worse.** STD-B-07 was fixed by #59 and STD-B-08 by #61
  and #62. Spec 025 deleted no code that a finding depends on, because the baseline had left the
  removed areas out of scope. It did narrow nine findings (§2). All 10 HIGH findings are still
  open.
- **One new finding:** SEC-P1-01, LOW. GitHub's default auto-triage rule dismissed two high
  Dependabot alerts that G-18 would have blocked on (§3). The founder turned the rule off on
  2026-12-09. The two high alerts are open again, so G-18 blocks until PR #68 upgrades them.
- **Evals:** for the first time, all three suites pass on the real model on this tree (§1). The
  baseline said earlier eval targets were claims CI had not checked. That is no longer true for
  the current cases.
- **Removed areas:** nothing is left behind outside the redirects, the retired-queue list, the
  migrations that already ran, and their tests (§5).
- **Deadline:** SCL-B-20 must be fixed before 2027-01-01. The implementer owns it, as a small PR
  of its own before 026 (next section).

## Due before 2027-01-01: SCL-B-20

`security_event` is partitioned by month. Migration 0002 creates the partitions for the month it
runs in and the month after, plus a default partition. 0008 only redefines the function. Nothing in
`apps/`, `packages/` or `infra/` ever calls `security_event_create_partition` again. The comment in
0002 says "the worker calls it ahead of each month", but no worker job does.

- **Staging** got 0002 in 2026-11, so it should have `security_event_y2026m11` and `y2026m12`.
  Checking that needs `pg_inherits` on staging.
- **On 2027-01-01** inserts keep working, but every event goes to `security_event_default`.
- **After that,** creating the 2027-01 partition fails. PostgreSQL refuses a partition whose range
  matches rows already in the default, and the append-only trigger rejects the DELETE that would
  move them out.
- **A database migrated in December**, such as a fresh production database, hits the same thing on
  2027-02-01.
- **CI never sees it,** because it builds a fresh database on every run.

**Fix:**
1. A migration that creates 2027-01 to 2027-03 now.
2. A monthly worker cron that calls the function two or three months ahead.
3. A test that fails when the next two months have no partition.

It is small and touches only `packages/db` and the worker, so it can be its own fix PR outside the
spec order. The implementer takes it right after the 025 closeout docs PR and before 026.

## 1. Tool results

| Check | Result on `fe5dbb6` | Baseline (`21a538c`) |
|---|---|---|
| `pnpm audit --prod --audit-level high` | 0 high or critical. 7 moderate or low, the same advisories as the open Dependabot alerts (§4) | 0 high or critical |
| `pnpm audit --audit-level high` (dev too) | 2 high through `@lhci/cli`: `basic-ftp` 5.3.1 (GHSA-c475-qrg2-pj4r) and `ws` 8.22.2 (GHSA-37g9-w4hg-h9qr). Dev only. GitHub auto-dismissed both; they reopened on 2026-12-09 (SEC-P1-01), and PR #68 brings this to 0 | The same 2 high |
| `pnpm knip --treat-config-hints-as-errors` | 0 issues. Only the eval-source ignores for `evals/extraction` and `evals/guide` are left; 026 removes them. `evals/agent` was cleaned in 025 | 4 unused dependencies, 66 unused exports, 17 unused types |
| `pnpm lint` (`--max-warnings 0`) | Passes, 0 warnings | 2 warnings that CI ignored |
| `pnpm typecheck` | Passes. About 120 test files are still not type-checked (STD-B-01), now including `evals/guide/test/score.test.ts` from #65 | Passes; 135 test files not type-checked |
| `pnpm test` | 25 tasks pass | Pass |
| `pnpm test:integration` | 122 files, 754 tests pass (PR #63 CI, verify job) | Pass |
| `pnpm lint:rls` | Passes (CI verify job) | Passes |
| e2e (G-17) | 48 specs pass in CI on every pull request and on `main` | About 60 specs, never run in CI |
| Portal bundles | Largest route 149.9 / 175 KB; editor chunks 123.9 / 130 KB | 149.9 / 175 KB; 123.8 / 130 KB |
| Guide size | Script 4.5 / 15 KB; first visit 13.2 / 150 KB; chat 4.9 / 30 KB | 5.2 / 15; 14.0 / 150; 4.9 / 30 |
| Lighthouse CI | Portal 9 URLs and guide 6 URLs, 3 runs each; every assertion passes. `/es/shared-content` was removed from the list | 10 portal URLs |
| Finder copies | None tracked (CI step since #59) | None tracked |
| Evals on the real model | All targets met on PR #63's head (run 48221147488). Agent: answerable 100%, mandatory escalations 100%, clarifying 100% (USD 0.23). Guide: drafting 96.8%, 0 invented facts, 0 translation issues (USD 0.47). Extraction: 209/209 fields (USD 0.35). `main` pushes skip them by design | Never run on the real model in CI |
| Eval spend | About USD 2.55 of the USD 20 budget, counted from the CI logs. `specs/025-simplification/quickstart.md` logs 1.50 and still needs run 48221147488 (USD 1.05) | — |
| CodeQL | 0 open. #9 and #23 dismissed by the founder | 1 open (#23), escalated |
| Secret scanning | 0 open | 0 open |
| GitGuardian | Not checked here; the incident stays with the founder | 1 incident open |
| Dependabot | At `fe5dbb6`: 8 open (7 medium, 1 low) and 3 auto-dismissed, 2 of them high. Since 2026-12-09, with the auto-dismiss rule off: 11 open (2 high, 8 medium, 1 low), so G-18 blocks until PR #68 merges (§3, §4) | Alerts were disabled |

## 2. Baseline findings

### Fixed

| ID | Sev | Fixed by | Now |
|---|---|---|---|
| STD-B-07 | LOW | #59 (343ba99) | The root `lint` runs with `--max-warnings 0`, so a new `no-console` warning fails CI. `consistent-type-imports` stays off, as the baseline planned. |
| STD-B-08 | MEDIUM | #61 (d437e41), #62 (05fd961) | The `e2e` job runs every `e2e/specs/*.spec.ts` with Postgres, Mailpit, the API, the worker, the guide and the portal, on every pull request, with no `continue-on-error`. Whether it is a required check depends on branch protection, which the auditor cannot read. |

### Still open, narrowed by phase 1

| ID | Sev | What changed | What is still open |
|---|---|---|---|
| SCL-B-01 | HIGH | 0041 dropped `agent_draft`, `sent_by` and `property_instruction_version_id` | `agent_trace` FKs `guest_message_id`, `reply_message_id`, `guide_version_id` and `workspace_instruction_version_id` have no index |
| SCL-B-02 | MEDIUM | The user-FK half is gone: 0041 dropped `chat_message.author_user_id`, `conversation.done_by` and `taken_over_by`, and `agent_trace.sent_by` | `guide_session(property_id)`, `stay_link(stay_id)` and `service_request(property_id)` have no index |
| SCL-B-05 | LOW | `explore_open_daily` was dropped | `guide_open_daily` and `service_request_daily` are indexed on `workspace_id` only |
| SCL-B-08 | LOW | `quiet-digest.ts` was deleted (`chat.quiet-digest` retired) | The other per-item loops are unchanged |
| SCL-B-16 | HIGH | Fewer jobs share the task: about 52 handler slots in all, 8 of them chat, instead of about 67 (copilot, Explore and PMS removed) | Chat replies still run at `localConcurrency` 8 on one 0.25 vCPU task, with no scaling |
| SCL-B-19 | LOW | The lost quiet-digest notice is gone | The split expiry and count statements, the email after the purge and the 60 s chat expiry remain |
| SCL-B-22 | MEDIUM | 24 handlers, about 52 slots (was about 67) | The worker pool is still `max: 5` |
| SCL-B-25 | LOW | Fewer child tables to purge (copilot, experience, payment and PMS tables dropped) | Still one `purge_due_workspaces()` call |
| SCL-B-30 | LOW | `explore_open_daily` was dropped | The other tables have no retention rule; the `idempotency_key` prune is unbounded, with no `created_at` index |

Three security findings changed location or scope without changing status:
- **SEC-B-24:** the `pms_connection` ciphertexts are gone (0041), but restricted values still use
  keys that never rotate.
- **SEC-B-25:** with `pms-*.ts` deleted, the tighter worker allowlist would cover only
  `services.ts`, `calendar-refresh.ts` and `csv.ts`.
- **SEC-B-29:** the push subscription schema moved from the deleted `inbox.ts` to
  `packages/contracts/src/push.ts:9`. The finding is unchanged.

### Still open, unchanged

The code behind each of these is unchanged; only line numbers moved. The Fix and When columns of
the baseline still apply.

- **Security (25):** SEC-B-01 to SEC-B-07, SEC-B-09 to SEC-B-16, SEC-B-18 to SEC-B-21, SEC-B-23,
  SEC-B-26 to SEC-B-28, SEC-B-30 and SEC-B-31. There are also SEC-B-24, SEC-B-25 and SEC-B-29
  above and SEC-B-08, SEC-B-17 and SEC-B-22 below, which makes 31.
- **Scalability (25):** SCL-B-03, SCL-B-04, SCL-B-06, SCL-B-07, SCL-B-09 to SCL-B-15, SCL-B-17,
  SCL-B-18, SCL-B-20, SCL-B-21, SCL-B-24, SCL-B-26 to SCL-B-29, and SCL-B-31 to SCL-B-35. There are
  also the nine above and SCL-B-23 and SCL-B-36 below, which makes 36.
- **Performance (10):** PERF-B-01 to PERF-B-10. #63 removed only `/es/shared-content` from the
  Lighthouse list (PERF-B-02).
- **Standards and observability (21):** STD-B-01 to STD-B-06 and STD-B-09 to STD-B-23. No error
  reporting or observability code changed in phase 1.

### Needs the environment

The code is unchanged. The check is the one in the baseline:
- **SEC-B-08:** the IP the API logs for a server-rendered guide fetch. The Explore server fetch is
  gone; the rest are still there.
- **SEC-B-17:** the response headers on a staging `/_next/static/*` asset.
- **SEC-B-22:** the guide Function URL's AuthType.
- **SCL-B-23:** `SHOW max_connections` and the DatabaseConnections metric.
- **SCL-B-36:** storage autoscaling and a FreeStorageSpace alarm.

### Totals

98 open: 10 HIGH, 36 MEDIUM, 37 LOW, 15 INFO. Phase 1 made none of them worse.

## 3. New findings

| ID | Sev | Finding | Fix | When |
|---|---|---|---|---|
| SEC-P1-01 | LOW | GitHub's default auto-triage rule for development-scope alerts dismissed Dependabot #2 (`basic-ftp`, GHSA-c475-qrg2-pj4r, high), #9 (`ws`, GHSA-37g9-w4hg-h9qr, high) and #5 (`basic-ftp`, medium) on 2026-12-08, the day alerts were enabled. All three come through `@lhci/cli`, a dev-only path. G-18 counts open alerts only, so these two high alerts never blocked anything, and nobody chose to dismiss them. Only the founder dismisses alerts. | **Decided 2026-12-09:** the founder turned off the preset "Dismiss low-impact alerts for development-scoped dependencies" (the malware preset was already off). #2, #5 and #9 are open again, and G-18 applies as written. PR #68 upgrades all three (§4). | Done (rule); PR #68 (alerts) |

## 4. Open Dependabot alerts

All were opened on 2026-12-08. #2, #5 and #9 were auto-dismissed that day and reopened on
2026-12-09 (SEC-P1-01), so 11 are open: 2 high, 8 medium, 1 low. None can be reached with
outside input. Every glob pattern in these paths is fixed by the code. The esbuild advisory
concerns its development server, which the repository never runs. `basic-ftp` and `ws` sit on
the Lighthouse CI tooling path only.

| # | Sev | Package (installed) | Path | Fix |
|---|---|---|---|---|
| 2 | **high** | `basic-ftp` 5.3.1 (GHSA-c475-qrg2-pj4r) | `@lhci/cli` → … → `get-uri` (dev) | Override to `^6.2.4` (PR #68) |
| 9 | **high** | `ws` 8.22.2 (GHSA-37g9-w4hg-h9qr) | `@lhci/cli` → `lighthouse` → `puppeteer-core` (dev) | In-range refresh to 8.23.1 (PR #68) |
| 5 | medium | `basic-ftp` 5.3.1 (GHSA-r4jh-29pc-gfqr) | As #2 | As #2 |
| 1 | medium | `esbuild` 0.18.20 (GHSA-67mh-4wv8-2f99) | `better-auth` → `drizzle-kit` → `@esbuild-kit/core-utils` | When `drizzle-kit` drops the deprecated `@esbuild-kit` packages |
| 3 | medium | `minimatch` 9.0.9, 10.2.6 (GHSA-g3hv-75wg-m249) | `eslint` (dev); `glob` 10 through `testcontainers` (dev) and `@opentelemetry/resource-detector-gcp` → `gaxios` → `rimraf` 5 | Parent upgrades (major versions) |
| 4 | medium | `basic-ftp` 5.3.1 (GHSA-5pm8-86m8-9m6r) | `@lhci/cli` → … → `get-uri` (dev) | Override to 6.2.4 (released 2026-10-30) |
| 6 | medium | `glob` 10.5.0 (GHSA-3g3m-2fjr-6pw4) | `testcontainers` `archiver` (dev); `gaxios` → `rimraf` 5 | Parent upgrades |
| 7 | medium | `glob` 14.0.5 (GHSA-qxr8-q827-836c) | `@sentry/node` → `@sentry/bundler-plugins` | In-range refresh to 14.0.6 (released 2026-11-12) |
| 8 | medium | `minimatch` 9.0.9, 10.2.6 (GHSA-c859-jr93-m5j4) | As #3 | Parent upgrades |
| 10 | medium | `glob` 7.2.3, 10.5.0, 14.0.5 (GHSA-c6wh-w8c3-cv3g) | All of the `glob` paths above, plus `rimraf` 3 through `chrome-launcher` (dev) | 14.x as #7; 7 and 10 need parent upgrades |
| 11 | low | `minimatch` 11.0.8 (GHSA-3924-r96c-gp9w) | `glob` 14.0.5 under `@sentry/bundler-plugins` | In-range refresh to 11.0.10 (released 2026-11-30) |

**BLOCKING (G-18) since the two high alerts reopened: PR #68.**
- **Changes:** it refreshes `glob` 14 to 14.0.7, `minimatch` 11 to 11.0.10 and `ws` to 8.23.1
  within their ranges, and overrides `basic-ftp` to `^6.2.4`, which resolves to 6.2.6.
- **Effect:** closes #2, #4, #5, #7, #9 and #11. #10 narrows to `glob` 7 and 10.
- **CI cost:** it changes only `pnpm-workspace.yaml` (where the overrides live) and
  `pnpm-lock.yaml`, so the eval path filters keep it on the fake model.
- **Still open after it:** #1, #3, #6, #8 and #10. They wait on parent releases and are listed
  again in the phase 2 audit.

## 5. Removed areas (baseline §7)

Checked on `main` with `git grep`, leaving out specs, docs and the migrations that already ran.

- **Flags and secrets:** `ViatorApiKey`, the Civitatis affiliate ID, `EXPERIENCES_MODE`,
  `PMS_MODE` and `PAYMENTS_MODE` no longer appear anywhere in code, infra or config.
- **Lighthouse:** neither list has a removed route.
- **Names of removed areas** appear only in:
  - the FR-012 redirects and their tests: `apps/portal/lib/redirects.ts` ends on 2027-03-08, and
    `redirects.test.ts` fails after that date, so the cleanup is forced;
  - `RETIRED_QUEUES` and its test;
  - the `removed-surface` and `migration-0041` integration tests;
  - the e2e checks that old links redirect;
  - the onboarding answer list for "which PMS do you use today". That is product data, not the
    integration, and it stays.
- **Deferred to 026** (PR #63's description and 026's tasks):
  - the `pms` value in `GUIDE_ITEM_SOURCES` (unreachable: 0041 maps stored items to `listing`);
  - the PMS sentences in the `restricted-values.ts` comments;
  - the two eval knip ignores.
- **Outside the repository:** PR #63's description lists two manual steps.
  - The four retired GitHub variables (Civitatis, experience image origins, Beds24, Hostex) are
    gone; the repository has one variable left.
  - Removing the `ViatorApiKey` SST secret from each stage was not checked here, because it needs
    AWS.

## 6. Into phase 2

- **Phase 2 is 026.** It touches eval paths, so the branch is reviewed before its pull request
  opens. It must carry the items deferred in §5.
- **Owners:**
  - the SCL-B-20 fix PR: the implementer, as a small PR of its own after the 025 closeout docs
    PR and before 026, well before 2026-12-31;
  - PR #68 (§4): the auditor. It must merge before G-18 lets any other pull request through.
- **Decided:** the founder turned off GitHub's auto-dismiss rule (SEC-P1-01, 2026-12-09).
- **Before production** (on hold), as the baseline said: SEC-B-01, SEC-B-05 and STD-B-17 to
  STD-B-20.
