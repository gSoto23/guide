# Tasks: The batch after #156 (045)

**Input**: [spec.md](spec.md), [plan.md](plan.md), the coordinator's brief of 2026-12-28.

## Phase 1: User Story 1, the reservation page's guide card (P1)

- [x] T001 [US1] `openedLine` in `apps/portal/components/calendar/stay-view.tsx` leaves out the device part at 0 devices (FR-A01)
- [x] T002 [US1] Tests in `apps/portal/test/stay-view.test.ts` with 0, 1 and 2 devices

## Phase 2: User Story 2, years on the guest guide's dates (P1)

- [x] T003 [US2] `yearShown`, `stayDay` and `stayEnds` with the year and whole ends in `packages/domain/src/time-text.ts`, with `packages/domain/test/time-text.test.ts` (FR-B01, FR-B03)
- [x] T004 [US2] The page script: the house's year for the Check-in row and sheet, «Disponible desde», an extra's day and the ended notice (`apps/guide/src/client/guide.ts`), Benefits (`client/benefits.ts`) and bookings (`client/bookings.ts`, `client/my-bookings.ts`) (FR-B01, FR-B02)
- [x] T005 [US2] The server's year in `packages/guest-ui/src/components/benefits.tsx` (`benefitsDay`), `arrival.tsx` (preview) and `apps/guide/src/components/booking.tsx` (FR-B02)
- [x] T006 [US2] Tests with the clock pinned: `apps/guide/test/*` and `packages/guest-ui/test/*` that assert dates, plus next-year cases; e2e `guest-us2.spec.ts` and `benefits-host.spec.ts` compute whether the year shows; guide size within 15 KB
- [x] T007 [US2] Local check at 320, 390 and 1280 px in es and en with a font as wide as CI's (not committed)

## Phase 3: User Story 3, the admin frame (P2)

- [x] T008 [US3] `hasWorkspace` in `AdminMe` (`packages/contracts/src/admin.ts`, `apps/api/src/admin/admin.controller.ts`) (FR-C01)
- [x] T009 [US3] «Portal de anfitrión» only with a workspace in `apps/portal/components/admin/admin-frame.tsx` (FR-C02)
- [x] T010 [US3] Tests: `apps/portal/test/admin-frame.test.ts`, `apps/api/test/integration/admin-access.test.ts`

## Phase 4: User Story 4, the access email (P1)

- [x] T011 [US4] `renderAccessInvitation` in `packages/emails/src/network/access-invitation.tsx`, with `packages/emails/test/access-invitation.test.ts` (FR-D02)
- [x] T012 [US4] `add` queues the email after commit, with the limits and `emailSent`; `resend` with its checks and admin log (`apps/api/src/admin/accesses.service.ts`, `business-parts.controller.ts`, `packages/domain/src/admin/index.ts`, `packages/contracts/src/admin.ts`) (FR-D01 to FR-D05, FR-D07)
- [x] T013 [US4] The access list: the add's two results, «Reenviar correo», the help line, the history label (`apps/portal/components/admin/access-list.tsx`, `packages/i18n/messages/*.json`) (FR-D04, FR-D06, FR-D08)
- [x] T014 [US4] Tests: `apps/api/test/integration/admin-accesses-email.test.ts` (after commit, out of the network, language, no account leak, limits, refusals, logs), `admin-access.test.ts` (the new route needs staff and the passkey), `apps/portal/test/access-list.test.ts`, e2e `admin-businesses.spec.ts` with Mailpit

## Phase 5: Technical follow-ups

- [x] T015 `purchaseInstant` in `apps/api/src/seed/benefits-history.ts` with `apps/api/test/unit/seed-purchase-instant.test.ts` (FR-E01)
- [x] T016 `notice.benefitsOnly` placeholder in `apps/guide/src/pages/guide-pages.tsx`, checked in the guide's page test (FR-E02)
- [x] T017 `HouseService.savedCodes` in one read (`apps/api/src/house/house.service.ts`), covered by `house-code.test.ts` (FR-E03)

## Phase 6: Documentation and checks

- [x] T018 `docs/qa/README.md` and `docs/qa/manual/60-equipo.md` (FR-F01)
- [x] T019 Format, lint, types, unit and integration tests, the e2e specs touched, knip
