# Tasks: Admin, the rest (033)

**Input**: Design documents from `/specs/033-admin-rest/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/admin-audit-api.md, quickstart.md

**Tests**: Required by the constitution (V, test-first). Test tasks come before the code they cover.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Confirm the branch `033-admin-rest` from `main` (69f6677) and `.specify/feature.json` → `specs/033-admin-rest`

## Phase 2: Foundational (blocks every story)

- [ ] T002 [P] Domain constants and helpers in `packages/domain/src/provider/audit.ts`: `HEAVY_DAY_PURCHASES = 6`, `HEAVY_VALIDITY_PURCHASES = 16`, `HEAVY_SAME_BUSINESS_MINUTES = 10`, `AT_BUSINESS_RADIUS_M = 150`, `LATE_ARRIVAL_MINUTES = 120`, `NOT_REGISTERING_VALIDATIONS = 3`, `AUDIT_NOTE_MAX = 500`, `ADMIN_AUDIT_PAGE_SIZE = 50`; `locationVerdict({ distanceM, accuracyM, businessPinned, purged })` (distance minus accuracy, ≤ 150 → at_business, else away rounded to 10 m) and `isLateArrival(deviceTime, receivedAt)` (> 120 minutes); export from the package index; unit tests in `packages/domain/test/provider-audit.test.ts` first
- [ ] T003 [P] `maskBenefitCode(code)` in `packages/domain/src/benefits/code.ts` (`LF-••••-7KQ2`: prefix and last four), unit test in `packages/domain/test/benefit-code.test.ts`
- [ ] T004 [P] `AUDIT_WARNING_RULES` += `heavy_day`, `heavy_validity`, `heavy_same_business` in `packages/domain/src/provider/model.ts`; `ADMIN_ACTIONS` += `warning.reviewed`, `business.pause_lifted`, `purchase.invoice_correct`, `purchase.clarification_requested`, `missing_report.reviewed` and `ADMIN_TARGET_KINDS` += `warning`, `purchase`, `missing_report` in `packages/domain/src/admin/index.ts`
- [ ] T005 Schema in `packages/db/src/schema/provider.ts`: `audit_warning.dedupe_key` (text, `char_length BETWEEN 1 AND 200`, unique partial index `audit_warning_dedupe_uq` where not null) and check `audit_warning_review_shape` (`(status = 'open') = (reviewed_at IS NULL) AND (status = 'open') = (note IS NULL)`); new table `purchase_review` (`purchase_id` uuid PK FK purchase restrict, `status` `correct|clarification`, `question` text null 1–500 and required for `clarification`, `reviewed_by` text FK user set null with partial index, `reviewed_at` timestamptz not null default now()); index `purchase_device_idx` on `purchase(device_time)` where `cancelled_at IS NULL`. In `packages/db/src/schema/benefits.ts`: `missing_purchase_report.reviewed_by` (FK user set null, partial index), `reviewed_at`, `review_note` (1–500) and check `missing_purchase_report_review_shape` (`(status = 'pending') = (reviewed_at IS NULL) AND (status = 'pending') = (review_note IS NULL)`)
- [ ] T006 Generate `packages/db/migrations/0064_admin_audit.sql` with `pnpm --filter @guidesk/db generate`, then append by hand: the `purchase_heavy_use()` function (`SECURITY DEFINER`, `search_path = pg_catalog, public`; lock the code `FOR NO KEY UPDATE`; day in `America/Costa_Rica`; counts > 5 per day, > 15 overall, another live purchase at the same business within 10 minutes either side; `ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`) and its `AFTER INSERT` trigger; RLS on `purchase_review` (enable, force, system policy, staff read, staff insert, staff update `clarification` → `correct`) with `GRANT SELECT, INSERT, UPDATE (status, reviewed_by, reviewed_at)`; `GRANT UPDATE (status, reviewed_by, reviewed_at, note) ON audit_warning` with policy `audit_warning_staff_review`; `GRANT UPDATE (status, reviewed_by, reviewed_at, review_note) ON missing_purchase_report` with policy `missing_purchase_report_staff_review`
- [ ] T007 [P] Move `businessOwners` from `apps/worker/src/jobs/money-emails.ts` to `packages/db/src/business-owners.ts` (exported from `@guidesk/db`), update the worker's import, delete the worker copy
- [ ] T008 [P] Contracts in `packages/contracts/src/admin-audit.ts` per contracts/admin-audit-api.md (queries, bodies, `AdminSummary`, `AuditWarningRow`, `NotRegisteringRow`, `PurchaseRow`, `PurchaseDetail`, `LocationVerdict`, `MissingReportRow`, `AuditCounts`, `Page`), exported from the package index
- [ ] T009 Database tests in `apps/api/test/integration/admin-audit-rls.test.ts`: a non-staff session cannot update `audit_warning`, `missing_purchase_report` or insert into `purchase_review`; staff can only move open → reviewed / pending → reviewed / clarification → correct; a reviewed row does not reopen (0 rows); staff cannot update other columns (permission denied); the shape checks refuse a reviewed row without a note
- [ ] T010 Shared audit reads in `apps/api/src/admin/audit-reads.ts`: `auditCounts(tx, includeDemo)` (open warnings; live purchases with no review row or `clarification`, and how many are flagged; pending reports) and the purchase row query (business, masked code, totals, flags with `geo_distance_m`, late, odd time, code warned, state, review)

**Checkpoint**: migration applies on a fresh test database; domain, contract and RLS tests pass.

## Phase 3: User Story 1 - See the month of the network at a glance (P1) 🎯 MVP

**Goal**: `/admin` shows «Resumen». **Independent test**: quickstart scenario 6.

- [ ] T011 [US1] API test `apps/api/test/integration/admin-summary.test.ts` first: tiles, pending, top four + others, split, demo excluded and included, past month, `400 invalid_month`, non-staff 404, the 500 ms budget with 10k purchases
- [ ] T012 [US1] `SummaryService` in `apps/api/src/admin/summary.service.ts` (research R7, R8) and `GET v1/admin/summary` in `apps/api/src/admin/summary.controller.ts`, registered in `apps/api/src/admin/admin.module.ts`
- [ ] T013 [P] [US1] i18n `admin.summary.*` in `packages/i18n/messages/es.json` and `en.json` («Resumen», «La red · {month}», «, al día {day}», tiles, «Pendientes» lines with details and «Nada pendiente», «Ventas por comercio · {month}», «Otros {count} comercios», «Todavía no hay compras este mes», «Para hosts {host} · Guidesk {guidesk} antes del costo de los canjes»)
- [ ] T014 [US1] `SummaryView` in `apps/portal/components/admin/summary-view.tsx` (month selector, `IncludeDemo`, `.metric-grid` tiles, Pendientes list with links, `BarList`, split line) and `apps/portal/app/[locale]/(admin)/admin/page.tsx` replacing the redirect; portal test `apps/portal/test/admin-summary.test.tsx`
- [ ] T015 [US1] Styles in `apps/portal/app/globals.css`: tiles 2 × 2 on phones and a row on desktop; Pendientes and the bars side by side from 1024 px

## Phase 4: User Story 2 - Review code and panel warnings (P1)

**Goal**: «Avisos» lists, closes and lifts pauses. **Independent test**: quickstart scenarios 1–3.

- [ ] T016 [US2] Trigger test `apps/api/test/integration/heavy-use.test.ts` first: sixth purchase in a day → one `heavy_day`; sixteenth → one `heavy_validity`; two at one business within 10 minutes (also when the second arrives queued, earlier device time) → one `heavy_same_business`; 11 minutes apart → none; cancelled purchases not counted; no second warning per key; the purchase and its points unchanged; timing guard
- [ ] T017 [US2] API test `apps/api/test/integration/admin-audit.test.ts` first: warnings list (open, reviewed, rule detail, businesses, masked code, `paused`, `notRegistering`), review with note (1–500), `409 already_reviewed`, admin log entry, pause lift with and without step-up, `409 not_paused`, non-staff 404
- [ ] T018 [US2] `AuditService` warnings list, review and pause lift in `apps/api/src/admin/audit.service.ts`; routes `GET warnings`, `POST warnings/:warningId/review`, `POST businesses/:businessId/pause/lift` (`@AdminStepUp()`) in `apps/api/src/admin/audit.controller.ts`; `LockoutService` available to the admin module
- [ ] T019 [P] [US2] i18n `admin.audit.*` for tabs, the warnings heading «Avisos de códigos · Solo avisan: nadie suspende el código», each rule in words, «Ver compras ›», «Marcar revisado», the note dialog, «Revisado: {note}», «Levantar pausa» and its confirmation, «{name}: {validations} validados y {bookings} reservas sin compra ›», errors
- [ ] T020 [US2] Portal A4 frame and warnings tab: `apps/portal/app/[locale]/(admin)/admin/purchases/page.tsx` (→ `/warnings`), `purchases/[tab]/page.tsx`, `apps/portal/components/admin/audit/purchases-tabs.tsx` (segmented tabs with counts), `audit-warning-card.tsx` (note dialog, «Levantar pausa» with `StepUpDialog`), `warnings-tab.tsx`; portal tests `apps/portal/test/audit-warnings.test.tsx`

## Phase 5: User Story 3 - Review invoices (P1)

**Goal**: «Facturas por revisar» with the photo, the checks and both outcomes. **Independent test**: quickstart scenario 4.

- [ ] T021 [US3] API test `apps/api/test/integration/purchases-audit.test.ts` first: invoices order (flagged first), location verdicts (at, away rounded, no pin, purged), late, odd time, detail with a signed photo link or null, `correct` from pending and clarification, `clarification` queues one email per active owner (mailbox) with the masked code and the question and logs it, `409 no_recipients` for a demo business, `409 already_reviewed`, `409 purchase_cancelled`, no coordinates or full code in any response, non-staff 404
- [ ] T022 [US3] Email `network.purchase_clarification` in `packages/emails/src/network/clarification.ts` (es, en; contact line only when configured), exported and listed with the other templates; render test
- [ ] T023 [US3] `PurchasesAuditService` list (`tab=invoices`), detail and review in `apps/api/src/admin/purchases-audit.service.ts`; routes `GET purchases`, `GET purchases/:purchaseId`, `POST purchases/:purchaseId/review` in `apps/api/src/admin/purchases-audit.controller.ts`
- [ ] T024 [US3] Retention keeps photos under clarification in `apps/worker/src/jobs/retention.ts`, with a case in the worker's retention test
- [ ] T025 [P] [US3] i18n for the invoice list and panel («Por revisar», «Factura correcta», «Pedir aclaración», «Aclaración pedida», «Monto en la foto {amount}», «Ubicación: En el comercio ✓», «Lejos del comercio ({meters} m)», «El comercio no tiene ubicación», «Ubicación borrada (más de 12 meses)», «Hecha {made} · Llegó {arrived}», «Llegó tarde», «La foto no está disponible», «Le llega al comercio por correo», «Este comercio no tiene a quién escribir», «Ya lo revisó {name}»)
- [ ] T026 [US3] Portal `invoice-review-panel.tsx` (photo with full-size dialog, checks paired with text, both actions, question dialog) and `invoices-tab.tsx` (list + panel side by side from 1024 px, the panel as its own view with a back link on phones); portal test `apps/portal/test/invoice-review.test.tsx`

## Phase 6: User Story 4 - Missing-purchase reports (P2)

**Independent test**: quickstart scenario 5.

- [ ] T027 [US4] API tests in `apps/api/test/integration/admin-audit.test.ts`: reports list (pending oldest first, reviewed), review with note, `409 already_reviewed`, admin log; the guest view shows `reviewed` and never the note (`apps/api/test/integration/guest-missing-purchase.test.ts`)
- [ ] T028 [US4] Reports list and review in `apps/api/src/admin/audit.service.ts` and routes `GET missing-reports`, `POST missing-reports/:reportId/review` in `audit.controller.ts`
- [ ] T029 [US4] Portal `missing-purchase-item.tsx` and `missing-tab.tsx`, with i18n; portal test

## Phase 7: User Story 5 - Every purchase (P2)

**Independent test**: quickstart scenario 7.

- [ ] T030 [US5] API tests: `tab=all` by month, business and `codeId` (every month, full code shown), paging (50, `hasMore`), `POST codes/lookup` (found, `404`)
- [ ] T031 [US5] `tab=all` and code lookup in `purchases-audit.service.ts` and `POST codes/lookup` in its controller
- [ ] T032 [US5] Portal `purchases-table.tsx` and `all-tab.tsx` (month, business, code filters; rows open the invoice panel), with i18n; portal test

## Phase 8: User Story 6 - Seven destinations (P3)

**Independent test**: quickstart scenario 8.

- [ ] T033 [US6] `apps/portal/components/admin/destinations.ts`: seven destinations in the plan's order with `inBar`; `admin-frame.tsx`: sidebar lists all, the bar shows three plus «Más» with an `admin-more-menu` popover; `MoreButton` takes an `area`; icons for Resumen and Compras; i18n `admin.frame.nav.summary`, `nav.purchases`, `nav.more`; `.admin-bottom-bar > ul` four columns; update `apps/portal/test/admin-*.test.ts` for the destinations

## Phase 9: Polish & Cross-Cutting

- [ ] T034 e2e `e2e/specs/admin-summary.spec.ts` and `e2e/specs/admin-audit.spec.ts` (staff fixture; A1 numbers from a seed; a warning reviewed; an invoice marked correct and a clarification seen in the mailbox; a report reviewed; «Más» on phones) with axe at 390 and 1280 px
- [ ] T035 [P] Docs: `docs/operations/provider-panel.md` §2 → «Levantar pausa»; `docs/plans/commission-network-implementation.md` 033 row and section (033a built, 033b corrections); `docs/plans/commission-network-ui-integration.md` A1 and A4 «Today» lines; `docs/audit/visual-review.md` (033's pages await the V1 check)
- [ ] T036 Gates: typecheck, lint, prettier, knip, unit and integration tests for the changed packages, the portal bundle budget, the e2e specs above
- [ ] T037 Commit, open the PR, send the auditor the head; merge under the rule

## Dependencies

- Phase 2 blocks every story. T005 → T006 → T009, T010.
- US1 needs T010 (counts). US2–US5 need T010. US3's email needs T007 and T022.
- US6 is independent of the API work and can land any time before the e2e (T034).
- T034 needs every story.

## Parallel Opportunities

- T002, T003, T004, T007, T008 touch different files.
- i18n tasks (T013, T019, T025) can be written alongside their API tasks.

## Implementation Strategy

1. Phase 2, then US1 (the MVP: `/admin` stops redirecting).
2. US2 and US3 (the audit's P1 work), then US4, US5 and US6.
3. Polish, one PR (033a).
