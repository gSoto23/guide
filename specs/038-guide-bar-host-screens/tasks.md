# Tasks: 038

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/api.md

**Tests**: each phase writes its tests first (constitution V).

## Phase 1: Setup

- [x] T001 Spec, plan, research, contracts and tasks in `specs/038-guide-bar-host-screens/`
- [x] T002 Send the auditor the design for «Sesiones abiertas» (shared notes) and the coordinator the passkey question

## Phase 2: US1, the guest guide (P1)

**Goal**: FR-001 to FR-011. **Independent test**: every guide page at 320, 390, 1024 and 1440 px.

- [x] T003 [P] [US1] Tests for `mapLinks()` in `packages/domain/test/maps/links.test.ts` (pin, address only, neither; nothing but the place)
- [x] T004 [P] [US1] Tests for the bar, the crumb and the business page in `packages/guest-ui/test/` and `apps/guide/test/{pages,brand,benefits-pages}.test.tsx`
- [x] T005 [US1] `mapLinks()` in `packages/domain/src/maps/links.ts`, used by `apps/api/src/guest/guest-guide.builder.ts` and `apps/api/src/benefits/benefits-read.service.ts`; contract in `packages/contracts/src/benefits.ts`; `links.directions` stays one release
- [x] T006 [US1] The bar and crumb in `packages/guest-ui/src/frame.tsx`; `nav.sos` leaves the guest catalogs
- [x] T007 [US1] Bar, crumb, emergency pill, language menu and chat panel styles in `packages/guest-ui/styles/guide.css` and `apps/guide/styles/chat.css`
- [x] T008 [US1] Business page and «Canjear puntos» in `apps/guide/src/pages/benefits-pages.tsx`
- [x] T009 [US1] The host's preview and the public home's drawing in `apps/portal/`
- [x] T010 [US1] Non-breaking space before «›» in `packages/i18n/messages/guest.{es,en}.json`, with a catalog test
- [x] T011 [US1] Browser tests: destinations at the same place on every page, 320 px, long name, language menu, chat panel, map buttons (`e2e/specs/{guide-desktop,guide-v2,benefits-guide,layout-sweep}.spec.ts`)

## Phase 3: US2, Inicio (P1)

**Goal**: FR-012 to FR-021. **Independent test**: owner, admin and invitado; a new account; 300 houses.

- [x] T012 [P] [US2] Tests for the rules in `packages/domain/test/host/` (tasks and rest, first name, 14 days)
- [x] T013 [P] [US2] Integration tests in `apps/api/test/integration/home.test.ts` (context lines, order, rest, roles, time zones, duplicates, next day, houses, query count and time with 300 houses)
- [x] T014 [US2] Rules in `packages/domain/src/host/`; contract in `packages/contracts/src/host.ts`
- [x] T015 [US2] `QuestionsService.summary()` in `apps/api/src/questions/questions.service.ts`; `HomeService` and its controller in `apps/api/src/home/`
- [x] T016 [US2] Inicio's parts in `apps/portal/components/home/`, its texts and styles; unit tests in `apps/portal/test/home-screen.test.ts`
- [x] T017 [US2] Browser test of Inicio on a phone and a computer, with axe

## Phase 4: US3, Compartir (P2)

**Goal**: FR-022 to FR-027.

- [x] T018 [P] [US3] Integration test: `guestName` for owners and admins, no stays for an invitado (`apps/api/test/integration/share*.test.ts`)
- [x] T019 [US3] `guestName` in `packages/contracts/src/share.ts` and `apps/api/src/share/stay-links.service.ts`
- [x] T020 [US3] The three cards in `apps/portal/components/share/`, texts and styles
- [x] T021 [US3] Browser tests: order, QR, menus, switch, message and steps, invitado, unpublished

## Phase 5: US4, Analítica (P2)

**Goal**: FR-028 to FR-031.

- [x] T022 [P] [US4] Unit tests for ticks, area and nearest day in `apps/portal/test/analytics.test.ts`
- [x] T023 [US4] Chart geometry in `apps/portal/lib/analytics.ts` and the chart in `daily-line-chart.tsx`
- [x] T024 [US4] The page in `apps/portal/components/analytics/analytics-view.tsx`, texts and styles
- [x] T025 [US4] Browser tests: filters in the address, keyboard, table, topics, invitado

## Phase 6: US5, fixes (P1)

**Goal**: FR-050 to FR-060.

- [x] T026 [US5] Integration tests with a session days old in `apps/api/test/integration/sessions.test.ts`
- [x] T027 [US5] The three routes in `apps/api/src/account/`, the library's endpoints disabled in `apps/api/src/auth/auth-events.ts`
- [x] T028 [US5] «Sesiones abiertas» on the new routes in `apps/portal/components/settings/open-sessions.tsx`
- [x] T029 [US5] Load errors with «Reintentar» in `security-settings.tsx`
- [x] T030 [US5] `PendingWorkspace` on Inicio and Ajustes, with a browser test on a computer
- [x] T031 [US5] Confirmation before leaving a workspace in `workspace-settings.tsx`
- [x] T032 [US5] Buttons of the identity dialog; «Datos de la casa» in `house-data-card.tsx` and `core-facts-form.tsx`
- [x] T033 [US5] Device names in `security-event-row.tsx`; unused styles and the preview's dead code go
- [x] T038 [US5] New recovery codes in the log and by email, and the device and place on every factor change: `auth-events.service.ts`, `options.ts`, the emails and the event names; `factor-notices.test.ts`
- [x] T039 [US5] Whole times (`packages/domain/src/time-text.ts`, every place that formats one), the actions of a guest's request, «Código postal» over its field, and the house's two facts on Inicio
- [x] T040 [US5] A passkey sign-in replaces that browser's session (`auth/options.ts`, `auth-events.service.ts`; `sessions.test.ts`); Preguntas loads up to the question Inicio asks for (`lib/question-groups.ts`)
- [x] T041 [US5] A passkey can be added after the identity step, whatever the age of the sign-in (FR-054): `freshAge: 0` in `auth/options.ts`; `auth-library-routes.test.ts` with every case, the closed routes and the list of open ones; `step-up.spec.ts` with and without a passkey
- [x] T042 [US5] Room for a whole time in Extras' rows from 1024 px, and «Vence hoy,» over its time from 1200 px (FR-061): `globals.css`, `extras-layout.spec.ts`

## Phase 7: Polish

- [x] T034 Amend 036b, 032a, 032c, 010, 035, 004, 017, 036a and 001, and ADR-0011
- [x] T035 Gates: lint, types, format, unused code, units, sizes
- [x] T036 Changed-area browser specs in Linux Chromium, with axe, at the six widths
- [x] T037 Screenshots in the shared notes; the list of differences from the pictures; the coordinator's go-ahead

## Dependencies

- Phases 2 to 6 are independent of each other. Inside each: tests, then rules and contracts, then API,
  then screens, then browser tests.
- T026 to T028 waited for the auditor's OK (2026-12-16).
- T037 comes before the push.

## Implementation strategy

US1 and US2 first (P1), then US3, US4, US5. Every part ships in the same PR.
