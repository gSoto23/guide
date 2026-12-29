# Tasks: Accounts with their team and houses, and support access (046)

**Input**: [spec.md](spec.md), [plan.md](plan.md). Part C waits for the auditor's read of the spec
and the coordinator's answers to Q1–Q4; its tasks may change with them.

## Phase 1: Part A, the team (US1)

- [x] T001 [US1] `accountTeam()` (members by role, then unexpired invitations) and `team` on the detail in `packages/db/src/admin/accounts.ts`
- [x] T002 [US1] `AccountTeamMember` and `AccountDetail.team` in `packages/contracts/src/admin.ts`
- [x] T003 [US1] «Equipo» (initial, email, role or «Invitación pendiente») in `apps/portal/components/admin/account-panel.tsx`, texts under `admin.accounts.team` in `packages/i18n/messages/{es,en}.json`
- [x] T004 [US1] Integration test: order, pending and expired invitations, keys per member in `apps/api/test/integration/admin-account-houses.test.ts`

## Phase 2: Part B, the houses and the sheet (US2)

- [x] T005 [US2] Houses with cover, zone and guide badge; `accountHouseSheet()` (counts and channel names only) in `packages/db/src/admin/accounts.ts`
- [x] T006 [US2] `GET /api/v1/admin/accounts/{workspaceId}/properties/{propertyId}` in `apps/api/src/admin/accounts.controller.ts` and `accounts.service.ts` (photo URLs through `PhotosService.memberImages` with the request's handle; `guideUrl` from `GUIDE_URL`)
- [x] T007 [US2] House rows and `apps/portal/components/admin/account-house-sheet.tsx` (drawing 2, «Ver la guía ↗» with `#sin-conteo`)
- [x] T008 [US2] `countOpen()` skips `#sin-conteo` in `apps/guide/src/client/guide.ts` (guide.js stays within 15 KB)
- [x] T009 [US2] Integration tests: the sheet's keys, no guest name or feed address, upcoming stays counted, a draft without a link, another account's house 404, a host 404
- [x] T010 [US2] Portal unit test `apps/portal/test/account-house-sheet.test.ts`; e2e `e2e/specs/admin-account-houses.spec.ts` (panel, sheet, axe, no open counted from «Ver la guía», one counted without the fragment)

## Phase 3: Part D, riders (US4)

- [x] T011 [US4] `BusinessesService` list and detail read one after another in `apps/api/src/admin/businesses.service.ts`
- [x] T012 [US4] `yearIn(timeZone)` in `packages/domain/src/time-text.ts`; `benefitsDay` (Costa Rica), the arrival rows (`guide.timeZone`) and the booking form's days (`booking.timeZone`) use the house's year; unit test in `packages/domain/test/time-text.test.ts`

## Phase 4: Part C, support access (US3), after the auditor's read

- [x] T013 [US3] Migration `0075_support_access.sql`: `support_access`, `session_assurance.support_entry_at`, `app_support_access_id()`, `app_is_support()`, support policies on the tables the open routes use, `support_guard()` and `support_audit()` triggers; Drizzle schema; `pnpm lint:rls`
- [x] T014 [US3] `withRlsContext` sets `app.support_access_id` for a caller with no membership in `packages/db/src/rls.ts`
- [x] T015 [US3] `WorkspaceActor`, `can("support", …)` in `packages/domain/src/permissions.ts`; `support` option in `WorkspaceAction`; the guard's support path, `access.support_denied`, `support_access_closed`, staff step-up in `apps/api/src/tenancy/`
- [x] T016 [US3] Mark the 68 routes of the spec's table; service branches for support (houses, house data, protected fields, preview, translations, code removal, «Guidesk» as writer), and the audit's B1 (support never turns the Wi-Fi password's sharing on), B2 (preview note), B3 (write-only note, warning from the request's values only), B4 (calendar stays from the worker), S2 (no plan or listing text) and S3 (`supportAccessId` on security events)
- [x] T017 [US3] `support-access.service.ts` and controller (open with a used-up passkey and a reason, 10 per hour, exit), `/me` `support`, staff removal and `staff:revoke` end accesses; admin actions, target kinds and security event types with their metadata allowlists
- [x] T018 [US3] Worker `support-sweep.ts` and the email `packages/emails/src/support/support-changes.tsx` (es, en)
- [x] T019 [US3] Admin portal: «Agregar casa», «Editar casa», `support-entry-dialog.tsx`
- [x] T020 [US3] Host portal support mode: workspace from `me.support`, banner, menu, not-found for other pages, house page cards, codes «Oculto · Cambiar», staff step-up, time-ended screen
- [x] T021 [US3] Integration tests: `apps/api/test/integration/support-access.test.ts` (entry, guard, RLS, guards, the access's end), `support-house.test.ts` (codes, B1 to B4, writer, security log), `support-routes.test.ts` (walks every registered route, S1 planted values, FR-C17 plan and price); `apps/worker/test/integration/support-sweep.test.ts`; `packages/emails/test/support-changes.test.ts`
- [x] T022 [US3] Portal unit tests (`apps/portal/test/support.test.ts`, support cases in `workspace-gate`, `house-data` and `security-events`) and e2e `e2e/specs/admin-support.spec.ts`

## Phase 5: Documentation and closing

- [x] T023 `docs/architecture/security.md` (SEC-15, SEC-16, SEC-27, §3, §5 rows, §6), `docs/architecture/adr/0018-staff-support-access.md`
- [x] T024 Privacy and terms pages, es and en, marked for the lawyer's review (OQ-35)
- [x] T025 `docs/qa/manual/60-equipo.md`: «Equipo» and the house sheet
- [x] T026 `docs/qa/manual/60-equipo.md` and `docs/qa/README.md`: support access
- [ ] T027 Local checks (lint, typecheck, unit, integration, knip, prettier), PR, CI, the auditor's review of the exact sha
