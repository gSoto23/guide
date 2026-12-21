# Tasks: No demo mode, a seed and a reset for test stages, an optional receipt photo (039)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md)

**Tests**: required by the constitution for money, permissions and commands that delete data.

## Phase 1: Setup

- [x] T001 Write spec, plan, research, data model, quickstart and checklist in specs/039-portal-qa-round/

## Phase 2: User Story 5 - Four number cards wrap two and two (P3, smallest, first)

- [ ] T002 [US5] Give a row of exactly four tiles four or two columns from 1024 px in apps/portal/app/globals.css (research R9)
- [ ] T003 [US5] Check Inicio's and Analítica's cards form full rows at 1024, 1180 and 1440 px in e2e/specs/host-home.spec.ts and e2e/specs/host-analytics.spec.ts

## Phase 3: User Story 4 - Register a purchase without a receipt photo (P2)

- [ ] T004 [US4] Make `purchase.invoice_photo_id` nullable and redefine `purchase_guard` in packages/db/migrations/0068_receipt_photo_optional.sql and packages/db/src/schema/provider.ts
- [ ] T005 [US4] Database tests: a purchase without a photo saves; another validation's or a rejected photo is still refused; no location is still refused, in packages/db/test/integration/
- [ ] T006 [US4] Make `photoId` optional in packages/contracts/src/provider.ts and apps/api/src/provider/purchases.service.ts (register and correct)
- [ ] T007 [US4] API tests for a purchase without a photo, its correction with a photo, and AC-SEC-004/005 in apps/api/test/integration/
- [ ] T008 [US4] The photo step reads as optional and the offline queue keeps purchases without one in apps/portal/components/provider/ and apps/portal/lib/provider/, with unit tests
- [ ] T009 [US4] Staff's lists keep purchases without a photo (left join) and show «Sin foto» in apps/api/src/admin/purchases-audit.service.ts and apps/portal/components/admin/audit/, with tests
- [ ] T010 [US4] Update SEC-23 and the risk register in docs/architecture/security.md, specs/029-provider-panel/spec.md, specs/033-admin-rest/spec.md, specs/033b-staff-corrections/spec.md and docs/architecture/adr/0013-provider-panel-browser-page-with-offline-queue.md; give the coordinator the business-model.md row
- [ ] T011 [US4] Browser test: register a purchase without a photo in e2e/specs/

## Phase 4: User Story 1 - One network, no demo (P1)

- [X] T012 [US1] Drop the demo columns, triggers and functions and redefine the zone and lookup functions in packages/db/migrations/0069_no_demo.sql and packages/db/src/schema/ (research R2)
- [X] T013 [US1] Remove the demo from packages/db/src (billing, reports, admin accounts, business owners, plans) and its database tests
- [X] T014 [US1] Remove the demo from packages/contracts and packages/domain (keep the two history labels, R3)
- [X] T015 [US1] Remove `createDemo`, `demoAllowed`, `includeDemo` and every demo filter from apps/api/src/admin, and the kind match from apps/api/src/benefits and apps/api/src/bookings
- [X] T016 [US1] Remove the demo skips from apps/worker/src/jobs
- [X] T017 [US1] Remove «Incluir demo», «Cuenta de demostración», «Crear demo», the «Demo» labels and the «Demostración» status from apps/portal, and their messages from packages/i18n
- [X] T018 [US1] Remove the guide's «Demo» booking note from apps/guide and packages/guest-ui
- [X] T019 [US1] Update the API, worker, portal and guide tests; replace e2e/specs/demo-network.spec.ts with a one-network check
- [X] T020 [US1] API test: a guide lists every business of its place that admin lists (SC-002)

## Phase 5: User Story 2 - Fill a test stage with one command (P1)

- [X] T021 [US2] Move apps/api/src/demo to apps/api/src/seed without marks, with neutral names
- [X] T022 [US2] Take the host, business and staff emails; check the accounts, the staff role and that the host and business are free (FR-010, FR-012)
- [X] T023 [US2] Give the business email one business and the other businesses a removed «Caja anterior» access (research R6)
- [X] T024 [US2] Draw the video in apps/api/src/seed/video.ts and the PDF in apps/api/src/seed/pdf.ts, with unit tests that the file processor accepts them
- [X] T025 [US2] Add video and PDF items, purchases without a photo, and real scores to the seeded guides
- [X] T026 [US2] The command in apps/api/src/cli/seed.ts with its module, and the `seed` script
- [X] T027 [US2] Integration test of the seed: coverage, owners, refusals (AC-SEC-001, AC-SEC-003)
- [X] T028 [US2] `seed` action in scripts/aws-task.sh
- [ ] T034 [US2] The seed's host and business accounts after a reset, which keeps only the staff account (waits on the coordinator's question R4)

## Phase 6: User Story 3 - Empty a test stage with one command (P1)

- [ ] T029 [US3] The reset in packages/db/src/cli/reset.ts and the `reset` script
- [ ] T030 [US3] Integration test of the reset: default and `--accounts`, refusals (AC-SEC-001, AC-SEC-002), all or nothing
- [ ] T031 [US3] `reset` action in scripts/aws-task.sh

## Phase 7: Polish

- [ ] T032 Run the fast gates, knip and the budgets; run the changed areas' browser tests in Linux Chromium
- [ ] T033 Update the docs that describe the demo (docs/plans, docs/architecture, the specs' notes) and the partner manual's notes in the shared notes

## Dependencies

- Phase 4 before Phase 5: the seed writes rows without marks.
- Phase 3 before Phase 5: the seed leaves some purchases without a photo.
- Phase 6 is independent of Phases 3 to 5.
