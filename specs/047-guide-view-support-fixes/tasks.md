# Tasks: The guide in Admin, support access fixes, and guest copy (047)

**Input**: [spec.md](spec.md), [plan.md](plan.md). Part A waits for the auditor's read of the spec
and the coordinator's English texts; its tasks may change with them.

## Phase 1: Part B, support access fixes (US2)

- [x] T001 [US2] Non-modal entry dialog while the passkey waits (`waitForPasskey`, `modal={!waiting}`) in `apps/portal/components/admin/support-entry-dialog.tsx`
- [x] T002 [US2] The support house grid, the sticky banner and the help text weight in `apps/portal/app/globals.css`; `--support-banner-height` from `apps/portal/components/shell/support-mode.tsx`
- [x] T003 [US2] `addPropertyHref` in `apps/portal/lib/support.ts`, used by `apps/portal/components/properties/property-list.tsx`
- [x] T004 [US2] No Extras tabs in support in `apps/portal/components/extras/extras-header.tsx`; no test chat in support in `apps/portal/components/guide/guide-preview.tsx`
- [x] T005 [US2] Rider FR-B08: the hourly count after the passkey check in `apps/api/src/admin/support-access.service.ts`, test in `apps/api/test/integration/support-access.test.ts`
- [x] T006 [US2] Unit tests in `apps/portal/test/support-fixes.test.ts` (the passkey sequence, only two `passkeyStepUp` callers and both pass `modal`, every `support-house*` class has a rule, `addPropertyHref`)
- [x] T007 [US2] E2E in `e2e/specs/admin-support.spec.ts` (a picker drawn into the page while the passkey waits, modal again after; the grid at 1280 and 390 px; the sticky banner; the blank form; no Extras tabs; no chat test); the picker stand-in moves to `e2e/helpers/webauthn.ts`

## Phase 2: Part C, guest copy and the steps row (US3)

- [x] T008 [US3] The founder's table in `packages/i18n/messages/guest.{en,es}.json`; `address.hint` and `benefits.oneCode` removed with their uses in `packages/guest-ui/src/components/{arrival,benefits}.tsx`
- [x] T009 [US3] `locked.fallback` out of the access rows and code notes in `packages/guest-ui/src/components/content.tsx`; the `.locked-fallback` rules out of `packages/guest-ui/styles/guide.css`
- [x] T010 [US3] `stepsSectionOf` in `apps/api/src/guest/guest-guide.builder.ts`; unit test `apps/api/test/unit/steps-section.test.ts`; integration test in `apps/api/test/integration/guide-blocks.test.ts`
- [x] T011 [US3] Guest-UI, guide and e2e tests on the new texts (`packages/guest-ui/test`, `apps/guide/test`, `e2e/specs/{benefits-guide,share-group}.spec.ts`)
- [x] T012 [US3] The guest chapter of the QA manual (`docs/qa/manual/{10-plan,40-huesped,50-comercio}.md`)
- [x] T013 [US3] Narrow-phone check of the longer titles in both languages in `e2e/specs/benefits-guide.spec.ts`: the Benefits title keeps one line from 390 px and takes two at most below it, broken between words, never cut and clear of the share button, at 320, 360, 390 and 1280 px (coordinator, 2026-12-28)

## Phase 3: Part A, the guide in Admin (US1)

- [x] T014 [US1] `guide.viewed` in `ADMIN_ACTIONS` (`packages/domain/src/admin/index.ts`); `StaffGuideView` in `packages/contracts/src/guides.ts`; `guideUrl` out of the sheet contract in `packages/contracts/src/admin.ts`
- [x] T015 [US1] `GuidePreviewService.staffView` in `apps/api/src/guest/guide-preview.service.ts` (target check on both ids, published content, stay view, sample code, `share: null`, the Wi-Fi password and the note set to null)
- [x] T016 [US1] `GET /api/v1/admin/accounts/{workspaceId}/properties/{propertyId}/guide` in `apps/api/src/admin/accounts.controller.ts` with the `guide.viewed` record; `guideUrl` and `linkPublicId` out of `apps/api/src/admin/accounts.service.ts` and `packages/db/src/admin/accounts.ts`
- [x] T017 [US1] Integration test `apps/api/test/integration/admin-guide-view.test.ts` (the seven audit tests in the spec, and the counts of N3)
- [x] T018 [US1] `#sin-conteo` out of `apps/guide/src/client/guide.ts` and its tests
- [x] T019 [US1] The page `apps/portal/app/[locale]/(admin)/admin/accounts/[workspaceId]/properties/[propertyId]/guide/page.tsx` and `apps/portal/components/admin/staff-guide-view.tsx`; texts under `admin.accounts.guideView`
- [x] T020 [US1] The sheet's same-tab link in `apps/portal/components/admin/account-house-sheet.tsx`; `?house=` in «Cuentas» (`accounts/page.tsx`, `accounts-page.tsx`, `account-panel.tsx`)
- [x] T021 [US1] Portal unit tests; e2e in `e2e/specs/admin-account-houses.spec.ts` (from the sheet to the view and back, the switch, no open counted, axe)

## Phase 4: Docs, screenshots and the PR

- [x] T022 `docs/qa/manual/60-equipo.md` (the guide view, the support fixes), `docs/qa/README.md`, `docs/architecture/security.md` SEC-27
- [x] T023 Screenshots of every changed screen (desktop and 390 px, es and en) compared with the drawings
- [ ] T024 Prettier, typecheck, lint, knip; the PR; CI green; the auditor's APPROVED on the exact sha; the coordinator's go-ahead
