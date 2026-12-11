# Tasks: Earnings and payouts

**Input**: `specs/031-earnings-payouts/` (plan.md, spec.md, research.md, data-model.md,
contracts/money-api.md, quickstart.md)

Tests come before the code they cover in each story (constitution V). `[P]` = different files, no
dependency on an unfinished task. Paths are from the repository root.

## Phase 1: Setup

- [X] T001 Add the domain folder `packages/domain/src/money/` with an `index.ts` exported from `packages/domain/src/index.ts`, and the contracts file `packages/contracts/src/money.ts` exported from its index

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Unit tests in `packages/domain/test/money/business-days.test.ts`: weekends, Holy Week 2026 and 2027, 25 Dec → 2 Jan, `addBusinessDays(…, 45)` hand-checked dates, `lastBusinessDayOfMonth` (31 Dec 2026 is Thursday; a month ending on a weekend or holiday), `MissingHolidayYear` for 2028
- [X] T003 [P] Holiday data in `packages/domain/src/money/holidays-cr.ts` (2026 and 2027 lists of research D6, with the sources in a comment) and `business-days.ts` (`isBusinessDay`, `addBusinessDays`, `lastBusinessDayOfMonth`, `hasHolidayYear`, `costaRicaDate`)
- [X] T004 [P] Unit tests in `packages/domain/test/money/statement-lines.test.ts` for the line rule (research D1): new purchase, late purchase with `madeMonth`, correction difference, cancellation after billing, cancelled before billing (no line), zero difference, credits; totals equal the sum of lines
- [X] T005 [P] The line rule as a pure function in `packages/domain/src/money/statement-lines.ts` (`statementLines(month, purchases with billed sums, unbilled redemptions)`), plus `dueOn(month)` (the 10th of the next month) and the simulated invoice reference format
- [X] T006 Schema `packages/db/src/schema/money.ts` with the seven tables and enums of data-model.md (`business_statement` unique `(business_id, month)`; `business_statement_line` unique `(redemption_id)` and `(statement_id, purchase_id)`; `host_earning` unique `(purchase_id) WHERE source = 'purchase'`; `payout_line` unique `(host_earning_id)`; one pending `payout_batch`; `payout_details` PK `workspace_id`; the checks of data-model.md), exported from the schema index; generate `packages/db/migrations/0057_*.sql`
- [X] T007 Custom migration `packages/db/migrations/0058_money_rls.sql`: force RLS and policies per data-model.md (owners not cashiers; workspace owners and admins; staff), grants (no UPDATE or DELETE on lines and earnings; column grants on statement and payout updates), the `statement_invoice_seq` sequence, the `purchase_host_earning` trigger (research D7) and the backfill of live purchases; update `packages/db/test` RLS lint expectations
- [X] T008 Integration tests in `packages/db/test/integration/money.test.ts`: policies per role (owner, cashier, other business, workspace owner, admin, agent, other workspace, staff), append-only refusals, the trigger (credit, correction, cancellation, 0 % share, no workspace), the backfill
- [X] T009 [P] Domain additions: `earnings.manage` in `packages/domain/src/permissions.ts` (owners and admins); `payout_details.changed` in `packages/domain/src/security-events.ts` (the bank-list export is logged as the admin action `payout.exported`, so it has no security event of its own); admin actions `statement.paid`, `statement.payment_undone`, `statement.called`, `collections.exported`, `payout.details_requested`, `payout.exported`, `payout.paid` in `packages/domain/src/admin/index.ts`; job queue names `statementCloseTick`, `statementClose`, `collectionsTick` in the domain's `JOB_QUEUES`
- [X] T010 Shared line query `statementSources` in `packages/db/src/money.ts` (purchases of the business before the month's end with their billed sum, unbilled redemptions) used by the worker and the API; `packages/db` exports it

## Phase 3: User Story 1 — Month close issues each business's statement (P1)

**Goal**: one statement per business and month, emailed to owners; P5 shows closed months.
**Independent test**: spec US1.

- [X] T011 [P] [US1] Worker integration tests `apps/worker/test/integration/statement-close.test.ts`: acceptance 1–7 and 9 of US1 (₡4,750 total; negative shop; rerun changes nothing; late purchase; correction after close; no activity; owner emails only; one business failing does not block another, by design: one job per business and month, each retried on its own); the tick enqueues only businesses past 02:00 on day 1 in their time zone; 1 000 purchases close in under 1 s
- [X] T012 [US1] `apps/worker/src/jobs/statement-close.ts`: `runStatementCloseTick` (enqueue with singleton key) and `runStatementClose` (business row lock, insert `ON CONFLICT DO NOTHING RETURNING`, lines from T010 and T005, totals, zero total as `paid`/`none`, simulated reference from the sequence, outbox email after commit); schedule both in `apps/worker/src/main.ts` (`5 * * * *` UTC); refuse `INVOICING_PROVIDER=simulated` in production in the worker config
- [X] T013 [P] [US1] Email `packages/emails/src/network/statements.ts` (es, en; with the reminder of T020) with month, purchases, sales, total or «Guidesk te paga», due date, configured instructions (`COLLECTION_INSTRUCTIONS_ES`/`_EN`, test text on staging), «Factura simulada {ref}», link to Estado; no rate, commission, credit or share; test `packages/emails/test/statements.test.ts`
- [X] T014 [US1] API integration tests in `apps/api/test/integration/provider-statement.test.ts` (changed): months from issued statements with status, paid date and method, reference; the running month includes late purchases with `madeMonth`; cashier 404
- [X] T015 [US1] `apps/api/src/provider/statement.service.ts` and `packages/contracts/src/provider.ts`: the running month from the shared query; months from `business_statement`; delete the 029 months query and the `computed` flag
- [X] T016 [US1] Portal P5: `apps/portal/components/provider/statement-view.tsx` and the history page show statement cards (Por pagar, Vencido, Pagado el … por …, Guidesk te paga, Guidesk te pagó, Factura simulada) and late purchases with their note; i18n `provider.statement` in `packages/i18n/messages/{es,en}.json`; update `e2e/specs/provider-statement.spec.ts`

## Phase 4: User Story 2 — Staff collect from businesses (P1)

**Goal**: A5 with mark paid, reminders, «Llamar» and the accounting export.
**Independent test**: spec US2.

- [X] T017 [P] [US2] API integration tests `apps/api/test/integration/money-collections.test.ts`: list and tiles; mark paid with step-up (refused without, logged with before and after); negative statement paid by Guidesk; undo (refused with `payout_depends`); call note; CSV export with formula escaping; the role matrix rows for A5; concurrent marks record once
- [X] T018 [P] [US2] Worker integration tests `apps/worker/test/integration/collections-tick.test.ts`: overdue from the 11th in Costa Rica time, reminder 1 on the 11th and 2 on the 15th once each, paid statements untouched, negative and zero totals untouched; the holiday alert from 1 October when next year is missing
- [X] T019 [US2] `apps/api/src/admin/collections.{controller,service}.ts`, registered in `admin.module.ts` beside the other staff screens: endpoints of contracts/money-api.md for A5 with `AdminStepUp` and `AdminLogService`
- [X] T020 [US2] `apps/worker/src/jobs/collections-tick.ts` (`15 * * * *` UTC; the FR-040 holiday alert is a `holidays_missing` job failure) and the reminder email in `packages/emails/src/network/statements.ts` (es, en; first and second reminder)
- [X] T021 [US2] Portal A5 `apps/portal/app/[locale]/(admin)/admin/collections/page.tsx`, `components/admin/{collections-view,statement-dialogs}.tsx`, the admin menu entry, i18n `admin.collections`; e2e `e2e/specs/admin-collections.spec.ts` with axe at 375 and 1280 px

## Phase 5: User Story 3 — The host sees what they earn (P2)

**Goal**: H12 Ganancias with tiles, the purchases list and «Cómo se paga».
**Independent test**: spec US3.

- [X] T022 [P] [US3] Unit tests `packages/domain/test/money/payouts.test.ts`: payable day, payout date, share status (waiting, scheduled, rolls over under ₡5,000 per host total, frozen, paid, undated), tiles
- [X] T023 [P] [US3] `packages/domain/src/money/payouts.ts` (statuses and payout dates of data-model.md «Derived values»)
- [X] T024 [US3] API integration tests `apps/api/test/integration/money-earnings.test.ts`: acceptance 1–8 of US3, the role matrix rows, ≤ 4 queries for 2 000 entries
- [X] T025 [US3] `apps/api/src/money/earnings.{controller,service}.ts`: `GET …/earnings` per contracts/money-api.md
- [X] T026 [US3] Portal H12 `apps/portal/app/[locale]/(app)/earnings/page.tsx`, `components/earnings/earnings-view.tsx` with the pills in `lib/earnings.ts`, the host menu entry for owners and admins only (`ManagersOnly`) and the no-access view for invitados, i18n `earnings`; `/settings/payouts` now redirects to `/earnings`

## Phase 6: User Story 4 — The host saves how Guidesk pays them (P2)

**Goal**: encrypted payout details with step-up and owner emails.
**Independent test**: spec US4.

- [X] T027 [P] [US4] Unit tests `packages/domain/test/money/payout-details.test.ts`: IBAN (CR, 22 characters, mod 97-10, spaces allowed on input), SINPE Móvil (8 digits, 5–8), holder name and ID limits, hints
- [X] T028 [P] [US4] `packages/domain/src/money/payout-details.ts` and the zod shapes in `packages/contracts/src/money.ts`
- [X] T029 [US4] API integration tests `apps/api/test/integration/money-payout-details.test.ts`: acceptance 1–5 of US4, AC-SEC-001, 003 and 006 (no value in logs or responses), the database holds ciphertext and the hint only
- [X] T030 [US4] `apps/api/src/money/payout-details.service.ts` and `PayoutDetailsController` in `apps/api/src/money/earnings.controller.ts`: vault encryption (AAD per research D10), step-up, security event, owner email `packages/emails/src/network/payouts.ts` (es, en)
- [X] T031 [US4] Portal `components/earnings/payout-details-form.tsx` in a dialog with `StepUpDialog`; e2e `e2e/specs/earnings.spec.ts` (Ganancias and the dialog, axe at 375 and 1280 px)

## Phase 7: User Story 5 — Staff pay the hosts once a month (P3)

**Goal**: A6 with «Pedir datos», the bank export and «Marcar como pagados».
**Independent test**: spec US5.

- [X] T032 [P] [US5] API integration tests `apps/api/test/integration/money-payouts.test.ts`: acceptance 1–7 of US5; the export freezes once and re-exports the pending batch; decrypted values only in the CSV; logged; the freeze race (two exports at once make one batch); released payouts free their shares; ≤ 5 queries for 500 hosts
- [X] T033 [US5] `apps/api/src/admin/payouts.{controller,service}.ts` with `apps/api/src/admin/bank-list.ts`, the one file allowed in the vault-lint list for decryption; emails in `packages/emails/src/network/payouts.ts` (the details request and the payout paid, es, en)
- [X] T034 [US5] Portal A6 `apps/portal/app/[locale]/(admin)/admin/payouts/page.tsx`, `components/admin/payouts-view.tsx` (the confirm dialog with the hosts and amounts), the admin menu entry, i18n `admin.payouts`; e2e `e2e/specs/admin-payouts.spec.ts`

## Phase 3 audit items taken in 031 (auditor, 2026-12-10, `docs/audit/phase-3.md`)

- [X] T040 SEC-P3-01: `purchase_guard` raises a device time earlier than the validation to the validation's time (ADR-0012's clamp), and `purchase_points` still writes `device_time_odd` for it (`packages/db/migrations/0058_money_rls.sql`); test in `packages/db/test/integration/money.test.ts`; SEC-24 note
- [X] T041 SCL-B-13 and SCL-B-17 for 031's queues: `queueOptions` in `packages/domain/src/jobs.ts` gives `statement-close.tick`, `statement.close` and `collections.tick` their policy and the `money.dead-letter` queue, used by the worker and the API; the ticks' schedules set `retryLimit: 0` and `expireInSeconds`, the close `expireInSeconds` (D-07); unit test in `apps/api/test/unit/job-queue.service.test.ts`
- [X] T042 The data map confirms retention for `benefit_code`, `code_validation`, `redemption`, `points_entry`, `missing_purchase_report` and `admin_action`, with 031's tables (`docs/architecture/security.md` §1.1)

## Review of PR #97 (auditor, 2026-12-11, at `ec943a2`)

- [X] T043 B1 (D-02): indexes on the ledger's foreign keys, partial where nullable: `host_earning.property_id` and `business_id`, `business_statement.paid_by` and `called_by`, `payout.paid_by`, `payout_batch.created_by`, `payout_details.changed_by` and `data_key_id` (`packages/db/src/schema/money.ts`, `packages/db/migrations/0059_money_indexes.sql`); with NIT 3 (one `purchase` line per purchase) and NIT 4 (the duplicate statement-line index dropped)
- [X] T044 B2 (FR-020): a frozen batch takes only shares whose payable day has come by the export day; A6's projection keeps its view (`packages/domain/src/money/payouts.ts`, `apps/api/src/admin/payouts.service.ts`); test of an export on Saturday 31 October 2026 in `packages/domain/test/money/payouts.test.ts`
- [X] T045 B3: triggers keep a paid payout and its lines unchanged: a payout moves only from pending to paid or released, a batch only from pending to closed, and lines leave only a released payout; a purge may still clear `workspace_id` and the staff columns (`0058_money_rls.sql`); tests in `packages/db/test/integration/money.test.ts`
- [X] T046 B4 (D-06): undoing a payment mark takes the bank export's lock before its check (`apps/api/src/admin/collections.service.ts`); concurrent test in `apps/api/test/integration/money-collections.test.ts`
- [X] T047 B5: `e2e/specs/brand-shell.spec.ts` expects Ganancias in «Más» and the sidebar; B6: CodeQL #30, the duplicated space in a test regex (`apps/api/test/integration/money-payouts.test.ts`)
- [X] T048 S1: a share a correction raises from 0 is filed as the purchase's entry, so Ganancias lists it; NIT 1: the trigger also reacts to a new host share (`0058_money_rls.sql`); test in `packages/db/test/integration/money.test.ts`
- [X] T049 S6: the first reminder also picks a statement left overdue by an undo (`apps/worker/src/jobs/collections-tick.ts`); test in `apps/worker/test/integration/collections-tick.test.ts`; S7 in part: a DELETE on statement lines, the trigger guards for staff, and the B4 race; NIT 5: the retention table covers the statements, batches and payout lines (`docs/architecture/security.md` §1.1)

Left for a follow-up PR before Guidesk pays real money (after the advisor's review and OQ-01),
listed in `docs/plans/commission-network-implementation.md` §4 and §5 as **H1 031 hardening**: S2 (the bank list
uses the details frozen at export), S3 (statement and reminder emails through the outbox or an
`emailed_at` retry), S4 (wire the FR-010 and FR-040 alerts), S5 (batch the key lookups and owner
reads), the rest of S7, and NITs 2 and 6–14.

## H1 031 hardening (own PR after #97, 2026-12-11)

- [X] T050 S2: each payout stores its details' `changed_at` at the freeze, kept by the payout guard (`0060_payout_details_frozen.sql`); the bank list decrypts only details that still match, so a payout whose host changed their details or whose workspace is gone is left out of every download, counted as `leftOut` and flagged in A6, and «Marcar como pagados» starts it unchecked (`apps/api/src/admin/bank-list.ts`, `payouts.service.ts`, `apps/portal/components/admin/payouts-view.tsx`, `payout-dialogs.tsx`); tests in `apps/api/test/integration/money-payouts.test.ts` and `packages/db/test/integration/money.test.ts`
- [X] T051 S3: the month close and the collections tick queue their emails through pg-boss in their own transaction (`packages/db/src/sql-executor.ts`, `apps/worker/src/jobs/statement-close.ts`, `collections-tick.ts`, `main.ts`); tests: a failed queue leaves no statement and no reminder stamp, and a pg-boss job rolls back with its transaction (`apps/worker/test/integration/transactional-queue.test.ts`)
- [X] T052 S4: `money_job_failed` alerts from the money dead-letter queue and a daily `money_holidays_missing` alert (`apps/worker/src/jobs/money-dead-letter.ts`, `collections-tick.ts`, `docs/operations/money.md`); test in `apps/worker/test/money-alerts.test.ts`
- [X] T053 S5: the bank list reads all data keys in one query and decrypts eight at a time (`preloadedDataKeyStore` in `packages/vault`); the tick reads the owners of every reminded business in one query
- [X] T054 S7, the rest: payout, batch and line visibility per role, the earnings trigger through the business's own correct and cancel, and two concurrent «Marcar como pagados»
- [X] T055 NITs: 2 (a zero statement is paid, `0060`), 6 (the year's paid total as bigint), 8 (money emails to active owners only, and A5's «Sin dueño» to match), 9 (the close locks the business `FOR NO KEY UPDATE`), 10 (the `payout.paid` record lists each payout's id, amount and outcome), 11 (the `payout_details.changed` event is written by a trigger in the same transaction, `0060`), 12 (control, zero-width and bidi characters dropped from the holder's name), 13 (real retry delays for the close and the email queue), 14 (a payment date is not before the statement's issue day, FR-012); the auditor's NIT on `expectReachable`'s doc comment
- [X] T056 NIT 7, accepted without a change: only staging purchases made before migration 0058 can have a device time before their validation (0058's guard clamps every later one, and production has none). Re-dating them would move purchases behind the November statements T039 checks, so they stay as they are.

## Phase 8: Polish and cross-cutting

- [X] T035 Account deletion (E2): the workspace deletion confirmation shows the unpaid amount and that it will not be paid (`apps/portal/components/workspace-settings.tsx`, from the earnings API's `unpaidCrc`; the account deletion text says owned workspaces' unpaid earnings go with it); test in `e2e/specs/earnings.spec.ts`
- [X] T036 Moved on 2026-12-10 (coordinator) to **D1 Demo network data** ([plan §4 and §5](../../docs/plans/commission-network-implementation.md#d1-demo-network-data)), which seeds 028–031 together before V1: a closed statement, earnings in each status and a paid payout, marked demo and kept out of A5/A6, the bank CSV and reminders
- [X] T037 [P] Docs: `docs/architecture/security.md` (SEC-26 and SEC-27 notes for 031), ADR-0012 change log (no payable column, payout lines, no open statement), `docs/architecture/overview.md` money flow line, the yearly holiday task in the operations runbook `docs/operations/money.md`
- [X] T038 Full gates: format, lint, typecheck, build, `lint:rls`, knip, unit, integration (db, api, worker), e2e on a fresh database, the portal `bundle:check`; record the results in quickstart.md
- [ ] T039 Staging checks with the founder after merge (quickstart «Staging»), synthetic data only

## Dependencies

- Phase 2 blocks everything. US1 blocks US2 (statements to collect) and the «waiting» status in
  US3. US3's domain (T022–T023) blocks US5. US4 blocks the bank export in US5.
- Within a story: tests, then services, then pages.

## Parallel examples

- Phase 2: T002/T003 with T004/T005 and T009.
- US1: T011 with T013 while T012 is written.
- US3 and US4 domain tasks (T022, T023, T027, T028) together.

## Implementation strategy

MVP is US1 + US2 (statements and collections). US3–US5 follow in one PR because H12 and A6 share
the payable rule; the PR is opened after T038.
