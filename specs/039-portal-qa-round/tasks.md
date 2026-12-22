# Tasks: Portal QA round (039)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md)

**Tests**: required by the constitution for money, permissions and commands that change data.

## Phase 1: Setup

- [x] T001 Write spec, plan, research, data model, quickstart and checklist in specs/039-portal-qa-round/

## Phase 2: User Story 4 - Four number cards wrap two and two (P3, smallest, first)

- [x] T002 [US4] Give a row of exactly four tiles four or two columns from 1024 px in apps/portal/app/globals.css (research R9)
- [x] T003 [US4] Check Inicio's and Analítica's cards form full rows at 1024, 1180 and 1440 px in e2e/specs/host-home.spec.ts and e2e/specs/analytics.spec.ts

## Phase 3: User Story 3 - Register a purchase without a receipt photo (P2)

- [x] T004 [US3] Make `purchase.invoice_photo_id` nullable and redefine `purchase_guard` in packages/db/migrations/0070_receipt_photo_optional.sql and packages/db/src/schema/provider.ts
- [x] T005 [US3] Guard tests through the API: a purchase without a photo saves; another validation's photo and a rejected photo are still refused, when registering and in a correction; no location is still refused, in apps/api/test/integration/provider-purchases.test.ts
- [x] T006 [US3] Make `photoId` optional in packages/contracts/src/provider.ts and apps/api/src/provider/purchases.service.ts (register and correct)
- [x] T007 [US3] API tests for a purchase without a photo, its correction with a photo, and AC-SEC-003/004 in apps/api/test/integration/
- [x] T008 [US3] The photo step reads as optional and the offline queue keeps purchases without one in apps/portal/components/provider/ and apps/portal/lib/provider/, with unit tests
- [x] T009 [US3] Staff's lists keep purchases without a photo (left join) and show «Sin foto» in apps/api/src/admin/purchases-audit.service.ts and apps/portal/components/admin/audit/, with tests
- [x] T010 [US3] Update SEC-23 and the risk register in docs/architecture/security.md, specs/029-provider-panel/spec.md, specs/033-admin-rest/spec.md, specs/033b-staff-corrections/spec.md and docs/architecture/adr/0013-provider-panel-browser-page-with-offline-queue.md; give the coordinator the business-model.md row
- [x] T011 [US3] Browser test: the purchase form shows the photo as optional in e2e/specs/provider-purchase.spec.ts

## Phase 4: User Story 1 - One network, no demo (P1)

- [x] T012 [US1] Drop the demo columns, triggers and functions and redefine the zone and lookup functions in packages/db/migrations/0071_no_demo.sql and packages/db/src/schema/ (research R2)
- [x] T013 [US1] Remove the demo from packages/db/src (billing, reports, admin accounts, business owners, plans) and its database tests
- [x] T014 [US1] Remove the demo from packages/contracts and packages/domain (keep the two history labels, R3)
- [x] T015 [US1] Remove `createDemo`, `demoAllowed`, `includeDemo` and every demo filter from apps/api/src/admin, and the kind match from apps/api/src/benefits and apps/api/src/bookings
- [x] T016 [US1] Remove the demo skips from apps/worker/src/jobs
- [x] T017 [US1] Remove «Incluir demo», «Cuenta de demostración», «Crear demo», the «Demo» labels and the «Demostración» status from apps/portal, and their messages from packages/i18n
- [x] T018 [US1] Remove the guide's «Demo» booking note from apps/guide and packages/guest-ui
- [x] T019 [US1] Update the API, worker, portal and guide tests; replace e2e/specs/demo-network.spec.ts with a one-network check
- [x] T020 [US1] API test: a guide lists every business of its place that admin lists (SC-002)

## Phase 5: User Story 2 - Fill a test stage with one command (P1)

- [x] T021 [US2] Move apps/api/src/demo to apps/api/src/seed without marks, with neutral names
- [x] T022 [US2] Take the host and business emails; check the accounts and that they are free (FR-010, FR-012)
- [x] T023 [US2] Give the business email one business and the other businesses a removed «Caja anterior» access (research R6)
- [x] T024 [US2] Draw the video in apps/api/src/seed/video.ts and the PDF in apps/api/src/seed/pdf.ts, with unit tests that the file processor accepts them
- [x] T025 [US2] Add video and PDF items, purchases without a photo, and real scores to the seeded guides
- [x] T026 [US2] The command in apps/api/src/cli/seed.ts with its module, and the `seed` script
- [x] T027 [US2] Integration test of the seed: coverage, owners, refusals (AC-SEC-001, AC-SEC-002)
- [x] T028 [US2] `seed` action in scripts/aws-task.sh, refusing production
- [x] T029 [US2] Create a missing host or business account (verified, no password, no workspace, not staff), run staff's part as the master, refuse a stage with no master and the master's email, in apps/api/src/seed/seed.ts and apps/api/test/integration/seed.test.ts (R4)
- [x] T030 [US2] Every seeded business has bookings off and no number (FR-019)
- [X] T031 [US2] Seed test: after the seed, staff's «Por revisar» and the purchases list include the seeded purchases without a photo, with «Sin foto», in apps/api/test/integration/seed.test.ts

## Phase 6: User Story 5 - The master administrator adds and removes administrators (P1)

- [x] T032 [US5] `user.is_master`, `staff_invitation` and `session_assurance.staff_change_at` in packages/db/migrations/0072_staff_users.sql and packages/db/src/schema/ (research R10)
- [x] T033 [US5] `staff:master` in packages/db/src/cli/staff.ts and packages/db/src/staff-admin.ts; `staff:revoke` refuses the master; `staff master` in scripts/aws-task.sh, with tests in packages/db/test/integration/staff-cli.test.ts
- [x] T034 [US5] Security events and admin actions in packages/domain; contracts in packages/contracts; the invitation email in packages/emails/src/network/staff-invitation.ts
- [x] T035 [US5] `v1/admin/users` (list, invite, remove, remove an invitation) with `MasterGuard`, one confirmation per change and 10 changes an hour in apps/api/src/admin/staff-users.service.ts and staff-users.controller.ts; acceptance in apps/api/src/admin/admin.guard.ts; no host workspace for an invited sign-up in apps/api/src/auth/auth-events.service.ts
- [x] T036 [US5] Integration tests for FR-050 to FR-059 and AC-SEC-005 in apps/api/test/integration/admin-users.test.ts
- [x] T037 [US5] «Usuarios» page, menu entry, step-up reason and the return to the admin after sign-in in apps/portal, with unit tests in apps/portal/test/staff-users.test.ts
- [X] T038 [US5] Browser test in e2e/specs/admin-users.spec.ts, run in Linux Chromium

## Phase 7: Security fixes from the PR #150 review (Part F)

- [x] T039 [P] Count an IPv6 client by its /64 in apps/api/src/common/limit-network.ts, the guest interceptor and the invitation lookup, with tests (FR-070)
- [x] T040 [P] Guide media by id needs a stay session except the cover and «Emergencias» in apps/api/src/guest/guest-guide.service.ts, with tests in apps/api/test/integration/guide-blocks.test.ts (FR-071)
- [x] T041 [P] Ids and role, not the email, in the admin log for business accesses in apps/api/src/admin/accesses.service.ts, with tests (FR-072)

## Phase 8: User Story 6 - The approved screens (P2)

- [x] T042 [P] [US6] Plan (23 to 25) and reply packs: `POST v1/workspaces/:ws/billing/reply-packs`, apps/portal/components/plan/, tests in apps/api/test/integration/reply-packs.test.ts (FR-083 to FR-086)
- [x] T043 [P] [US6] Host Extras (17 to 22): Pedidos, Lo que ofreces, Historial and the extra's page; `status=upcoming`, request images and the house summary in the API, with tests in apps/api/test/integration/host-month.test.ts (FR-082)
- [x] T044 [P] [US6] Business panel (13 to 16): Validar as the purchase page, Compras with Canjes, Reservas, Estado with how the total comes out; `GET /provider/me` person, the day's redemptions and the statement's commission, with tests (FR-081)
- [X] T045 [P] [US6] Admin (01 to 08 and 12): the menu in groups, Resumen, Comercios and a business's page, Souvenirs, Compras, Cobros, Pagos, Cuentas, phones (FR-080)
- [X] T046 [US6] Merge the four builders' branches, run the gates and the changed areas' browser tests in Linux Chromium, and put screenshots per group in the shared notes for the coordinator
- [X] T047 [US6] Add the builders' behaviour lists to the spec's Part G

## Phase 9: User Story 7 - A public example guide (P3)

- [X] T048 [US7] Design D5 reviewed by the auditor (shared notes, design-demo-stay.md)
- [X] T049 [US7] Build and test what the review approves; write its requirements in the spec's Part H

## Phase 10: Polish

- [x] T050 Run the fast gates, knip and the budgets for the demo removal; run its browser tests in Linux Chromium
- [x] T051 Update the docs that describe the demo (docs/plans, docs/architecture, the specs' notes) and the partner manual's notes in the shared notes
- [X] T053 Staging follow-ups from PR A (FR-091 to FR-093a): the preview's house-link view, the house link card, the ended-stay notice's gap, and the texts about the house link and public values
- [X] T055 Fix the coordinator's screenshot review findings 1 to 22 (FR-095 to FR-104) in two builders' branches, merged
- [X] T054 Seed follow-ups (FR-094) and the review's seed findings 23 and 24, in the seed builder's branch
- [X] T056 Fix the coordinator's round-2 review items 1 to 14 (FR-105 to FR-111): the 24-hour clock, Estado's width, the business page's «Guidesk le paga», Cuentas' panel, Resumen's names, the emails' ellipsis and the small fixes
- [X] T057 Merge the round-2 seed items 15 to 19 from the seed builder's branch, retake the changed screenshots plus 05-compras-abierta-phone, and update the shots' notes
- [X] T052 Run every step of CI's verify job on the final commit, in CI's order, the build included

## Dependencies

- Phase 4 before Phase 5: the seed writes rows without marks.
- Phase 3 before Phase 5: the seed leaves some purchases without a photo.
- Phase 6 before T029: the seed runs as the master.
- T045 before T031: the admin builder changes staff's purchase lists.
- The reset is spec 040's (Part C).
