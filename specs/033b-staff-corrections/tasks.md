# Tasks: Staff corrections and reversals (033b)

**Input**: Design documents from `/specs/033b-staff-corrections/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/staff-changes-api.md, quickstart.md

**Tests**: Required by the constitution (V, test-first). Test tasks come before the code they cover.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Confirm the branch `033b-staff-corrections` from `main` (319763e) and `.specify/feature.json` → `specs/033b-staff-corrections`; record the five 033 decisions as founder-confirmed in `specs/033-admin-rest/spec.md` and `docs/plans/commission-network-implementation.md`

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Domain in `packages/domain/src/admin/index.ts`: `ADMIN_ACTIONS` += `purchase.corrected`, `purchase.cancelled`, `redemption.reversed`; `ADMIN_TARGET_KINDS` += `redemption`. In `packages/domain/src/money/statement-lines.ts`: `CreditableReversal { redemptionId, costCrc, madeMonth }`, a `reversal` draft line `{ kind: "reversal", redemptionId, amountCrc, madeMonth }` and a fourth `statementLines` argument (default `[]`) whose lines count in `commissionCrc`; unit tests first in `packages/domain/test/money/statement-lines.test.ts`
- [X] T003 Schema: `purchaseStaffChange` and `redemptionReversal` in `packages/db/src/schema/provider.ts` per data-model.md (`kind` in `correction|cancellation`; `total_after` 1–5 000 000 and ≠ `total_before` for a correction, NULL for a cancellation; `reason` 1–500; `changed_by`/`reversed_by` FK user set null; index `purchase_staff_change_purchase_idx (purchase_id, changed_at)`); `POINTS_SOURCES` += `reversal` and the `points_entry_source_link` branch in `packages/db/src/schema/benefits.ts`; line kind `reversal`, its shape branch and the unique index on (`redemption_id`, `kind`) in `packages/db/src/schema/money.ts`
- [X] T004 Generate `packages/db/migrations/0065_staff_changes.sql` with `pnpm --filter @guidesk/db generate`, then append by hand: `purchase_staff_change_check` (BEFORE INSERT, definer: lock, `not_found`, `purchase_cancelled`, `total_changed`, `same_total`, stamp), `purchase_staff_change_apply` (AFTER INSERT, definer: update the purchase), `redemption_reversal_stamp` (BEFORE INSERT, definer: lock, stamp), `redemption_reversal_points` (AFTER INSERT, definer: `reversal` points entry), immutability triggers for the application role, RLS (enable, force, system, staff read, staff insert with the user check) and `GRANT SELECT, INSERT`
- [X] T005 Database tests first in `apps/api/test/integration/staff-changes-db.test.ts`: a non-staff session cannot insert into either table; staff cannot insert for another user; a correction past the window moves the total, the points, the host earnings; a cancellation zeroes them and unties a booking; `total_changed`, `same_total`, `purchase_cancelled` refuse; a second reversal fails; a reversal adds one `reversal` points entry; rows cannot be updated or deleted by the application role; the business's own correction after 30 minutes is still `correction_closed`
- [X] T006 [P] Contracts in `packages/contracts/src/admin-audit.ts` per contracts/staff-changes-api.md (`purchaseCorrectionSchema`, `purchaseCancellationSchema`, `redemptionReversalSchema`, `auditRedemptionsQuerySchema`, `AuditRedemptionRow`, `AuditRedemptionDetail`, `AuditStaffChange`, `AuditPurchaseDetail.commissionRates` and `.staffChanges`); `ProviderStatement.reversals` in `packages/contracts/src/provider.ts`; `PointsEntryView.kind` += `reversal` in `packages/contracts/src/benefits.ts`
- [X] T007 [P] Emails in `packages/emails/src/network/staff-change.ts`: `renderPurchaseCorrected`, `renderPurchaseCancelled`, `renderRedemptionReversed` (es, en; masked code; reason; contact line only when configured), exported from the package index; tests in `packages/emails/test/staff-change.test.ts`

**Checkpoint**: the migration applies on a fresh test database; domain, email and database tests pass.

## Phase 3: User Story 1 - Correct a purchase's amount after the window (P1) 🎯 MVP

**Goal**: «Corregir monto» works end to end. **Independent test**: quickstart scenarios 1 and 2.

- [X] T008 [US1] API test first in `apps/api/test/integration/admin-staff-changes.test.ts`: correct past the window (detail, points, host earnings, one admin log entry with before, after and reason, one outbox email per owner); stale `expectedTotalCrc` → 409 `total_changed` with the current total; same total → 422; cancelled → 409; no owners → saved, no email; non-staff → 404; no step-up → 403 `step_up_required`
- [X] T009 [US1] `StaffChangesService.correct` and `POST v1/admin/purchases/:id/correct` (`@AdminStepUp()`) in `apps/api/src/admin/staff-changes.{service,controller}.ts`, registered in `apps/api/src/admin/admin.module.ts`; translate the trigger's refusals to the contract's problems; emails in `afterCommit`
- [X] T010 [US1] `PurchasesAuditService.detail` adds `commissionRates` and `staffChanges` (newest first, staff names) in `apps/api/src/admin/purchases-audit.service.ts`
- [X] T011 [US1] Update `apps/api/test/integration/admin-access.test.ts`: the new routes, `STEP_UP_ROUTES` += the three writes
- [X] T012 [US1] Worker test in `apps/worker/test/integration/statement-close.test.ts`: a staff correction after a close adds one `correction` adjustment on the next statement and leaves the closed one unchanged
- [X] T013 [P] [US1] i18n `admin.audit.change.*` in `packages/i18n/messages/es.json` and `en.json`: «Corregir monto», «Monto nuevo», «Motivo», the preview («Comisión {from} → {to} · Puntos del huésped por esta compra {fromPoints} → {toPoints}»), «Cambios de Guidesk», «{from} → {to}», «Corregida por Guidesk», problems `total_changed`, `same_total`
- [X] T014 [US1] `CorrectDialog` in `apps/portal/components/admin/audit/staff-change-dialogs.tsx` and the actions plus the «Cambios de Guidesk» list in `apps/portal/components/admin/audit/invoice-review-panel.tsx`; portal test `apps/portal/test/staff-change-dialogs.test.ts` (preview math, validation)

## Phase 4: User Story 2 - Reverse a redemption made by mistake (P1)

**Goal**: «Revertir canje» works end to end. **Independent test**: quickstart scenarios 3 and 4.

- [X] T015 [US2] API tests first, in `admin-staff-changes.test.ts`: redemption list (month, business, code, demo, page) and detail; reverse (detail, points back, admin log, emails); second reversal → 409 `already_reversed`; non-staff 404; no step-up 403
- [X] T016 [US2] `statementSources` in `packages/db/src/money.ts`: leave out reversed redemptions; add `reversals` (credited, reversed before the month's end, no `reversal` line) with the redeemed month in the business's zone; the close tick and line insert in `apps/worker/src/jobs/statement-close.ts`; worker tests: reversal before the credit → no credit; after → one `reversal` line on the next statement; closed statement unchanged
- [X] T017 [US2] `RedemptionsAuditService` (list, detail) and `GET v1/admin/redemptions`, `GET v1/admin/redemptions/:id` in `apps/api/src/admin/redemptions-audit.{service,controller}.ts`; `StaffChangesService.reverse` and `POST v1/admin/redemptions/:id/reverse` (`@AdminStepUp()`)
- [X] T018 [US2] Estado: `reversals` in `apps/api/src/provider/statement.service.ts` (running and closed months) and «Canje revertido por Guidesk · {points} · canjeado en {month}» in `apps/portal/components/provider/statement-view.tsx`; API test in `apps/api/test/integration/provider-statement.test.ts`
- [X] T019 [US2] Guest history: `reversal` entries in `apps/api/src/benefits/benefits-read.service.ts` (already mapped by source; check the business name) and the «Canje revertido» label in the guide (`apps/guide`); API test in `apps/api/test/integration/guest-benefits.test.ts`
- [X] T020 [P] [US2] i18n: `admin.audit.redemptions.*`, `admin.audit.reverse.*`, the `Compras · Canjes` switch, problem `already_reversed`; provider statement reversal line; guide `benefits.reversal`
- [X] T021 [US2] Portal: the «Compras · Canjes» switch in `apps/portal/components/admin/audit/all-tab.tsx` (`?kind=redemptions` through `apps/portal/app/[locale]/(admin)/admin/purchases/[tab]/page.tsx`), `RedemptionsList` and `RedemptionPanel` with «Revertir canje» in `apps/portal/components/admin/audit/redemptions.tsx`

## Phase 5: User Story 3 - Cancel a purchase that should not exist (P2)

**Goal**: «Anular compra» works end to end. **Independent test**: quickstart scenario 5.

- [X] T022 [US3] API test first in `admin-staff-changes.test.ts`: cancel (state, points to zero with a shortfall warning, host earnings to zero, booking back to its earlier state, admin log, emails); then correct or cancel again → 409 `purchase_cancelled`
- [X] T023 [US3] `StaffChangesService.cancel` and `POST v1/admin/purchases/:id/cancel` (`@AdminStepUp()`); the «Anular compra» dialog in the purchase panel; i18n `admin.audit.cancel.*`

## Phase 6: User Story 4 - See what Guidesk changed (P3)

- [X] T024 [US4] Covered by T010, T014, T018 and T021: the detail lists every staff change newest first, Estado lists reversal lines, the redemption detail shows its reversal. Check the multi-change ordering in the API test.

## Phase 7: Polish

- [X] T025 e2e `e2e/specs/admin-staff-changes.spec.ts`: a staff member with a passkey corrects a purchase, cancels another, reverses a redemption; axe at 390 and 1280 px on the dialogs and the «Canjes» list
- [X] T026 Docs: `docs/operations/provider-panel.md` (staff fix purchases and redemptions in A4, not SQL), `docs/plans/commission-network-ui-integration.md` A4 (033b built), `docs/plans/commission-network-implementation.md` (033b built)
- [X] T027 Fast gates: typecheck, lint, prettier, knip, the changed areas' tests, the portal bundle budget; then the PR

## Dependencies

- Phase 2 blocks everything. US1 and US2 can go in either order after it; US3 reuses US1's service
  and panel. US4 is covered by the others.

## Implementation Strategy

US1 first (the most frequent support case), then US2, then US3, then the e2e and docs. One PR.
