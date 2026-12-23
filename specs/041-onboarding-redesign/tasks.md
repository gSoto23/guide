# Tasks: Onboarding in its own frame, and accounts with no workspace (041)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: User Story 1, onboarding in its own frame (P1)

- [x] T001 [US1] Move onboarding to `apps/portal/app/[locale]/(onboarding)/` with its own layout
  (`MeProvider` and `OnboardingShell`); the title and subtitle render on the server (FR-001,
  FR-005, FR-008)
- [x] T002 [US1] `components/onboarding/onboarding-shell.tsx`: logo, «Cerrar sesión», and «Lo que
  sigue» with the corrected first step (FR-001, FR-007)
- [x] T003 [US1] `components/onboarding/onboarding-form.tsx`: radio cards, «No / Sí» with the
  program list and «Otro», country placeholder, full-width «Continuar» (FR-002 to FR-006)
- [x] T004 [US1] `lib/onboarding.ts`: the request body from the answers, and the programs «Sí»
  lists (FR-003)
- [x] T005 [US1] Texts in `packages/i18n/messages/es.json` and `en.json`; drop «No uso ninguno» and
  «Elige una opción» (FR-008)
- [x] T006 [US1] Styles in `apps/portal/app/globals.css`: the frame's header, the cards (thicker
  border and forced colors), «Lo que sigue» (FR-002, FR-007)

## Phase 2: User Story 2, accounts with no workspace (P1)

- [x] T007 [US2] `lib/no-workspace.ts`: where `/start` sends an account, staff first, and which
  pages need a workspace (FR-010, FR-012)
- [x] T008 [US2] `components/start-redirect.tsx` and the onboarding form use it (FR-010, FR-011)
- [x] T009 [US2] `lib/me-context.tsx`: a failed `/me` is its own state (FR-015)
- [x] T010 [US2] `components/shell/workspace-gate.tsx`: the shell's mark, the gate, the empty state
  and the retry, in the `(app)` layout (FR-012 to FR-015)
- [x] T011 [US2] `components/app-header.tsx`, `shell/shell-account.tsx`, `shell/nav-link.tsx`: the
  menu of «Mi cuenta» and «Seguridad», no switcher or account row (FR-012)
- [x] T012 [US2] `components/create-workspace-form.tsx`, shared by the switcher and the empty state;
  drop «Sin espacio de trabajo: crea uno» (FR-014)

## Phase 3: User Story 3, the staging check of 2026-12-22 (P2)

- [x] T019 [US3] Sidebar foot in every frame: `globals.css` (`.side-foot` sticky, `.more-menu`
  scrolls), `components/app-header.tsx` (host foot) (FR-016, FR-017)
- [x] T020 [US3] Business account: `components/provider/provider-sign-out.tsx` (sign-out with the
  queue warning, the phone's account menu), `provider-shell.tsx` (the foot),
  `business-switcher.tsx` (chooser only with several businesses); «Salir» becomes «Tu cuenta» in
  `packages/i18n` (FR-018, FR-019)
- [x] T021 [US3] Calendar filters per workspace, dropped when their house does not come back:
  `lib/calendar.ts`, `components/calendar/calendar-view.tsx` (FR-020)
- [x] T022 [US3] Calendar bars leave out a name with no room: `globals.css` container queries
  (FR-021)
- [x] T023 [US3] Stay message placeholder: `packages/domain/src/guest/messages.ts`,
  `apps/api/src/share/stay-messages.service.ts`; amend spec 004 US4 scenario 3 (FR-022)
- [x] T024 [US3] One name per place: `placeLine` in `packages/domain/src/properties/cr-divisions.ts`,
  used by `apps/api/src/properties/property-mapper.ts` and `apps/api/src/guest/guest-guide.builder.ts`
  (FR-023)
- [x] T025 [US3] House tabs hold still: `components/properties/property-tabs.tsx`, `globals.css`
  (FR-024)
- [x] T026 [US3] Drag handles centered: `globals.css` (FR-025)
- [x] T027 [US3] Business welcome and menu: `components/provider/welcome.tsx`, `destinations.ts`
  (FR-026)
- [x] T028 [US3] Reservas: the empty detail's card, the page's width for the pill:
  `components/provider/bookings-panel.tsx`, `globals.css` (FR-027)
- [x] T029 [US3] Canjes says it is empty once: `components/provider/purchases-page.tsx` (FR-028)
- [x] T030 [US3] Tests: unit (`provider-account.test.ts`, `calendar-helpers.test.ts`,
  `provider-business.test.ts`, `provider-commission.test.ts`, domain `messages.test.ts` and
  `cr-divisions.test.ts`), API `stay-messages.test.ts`, browser (`desktop-layout`, `calendar`,
  `guide-us1-draft`, `provider-validate`, `bookings-panel`, `provider-statement`, `guest-us4`)

## Phase 4: Tests and records

- [x] T013 Unit tests: `apps/portal/test/no-workspace.test.ts` (the redirect order),
  `onboarding.test.ts` (the body), `workspace-gate.test.ts` (the empty state for each account, the
  retry, the shell's mark)
- [x] T014 Browser tests: `e2e/specs/onboarding-no-workspace.spec.ts` (each account type, keyboard,
  axe and no sideways scroll at 390, 768 and 1280 px); onboarding and the empty state in the layout
  sweep; `us1-signup`, `us5-lifecycle` and `desktop-layout` follow the new screens
- [x] T015 Amend spec 001 FR-005, FR-007, FR-024 and its «Last workspace removed» edge case
- [x] T016 Screenshots in Spanish and English at 390 and 1280 px for the coordinator's review
- [x] T017 Fixes from the coordinator's review and staging checks, in this same change: the eight
  onboarding and empty-state fixes (FR-001, FR-004, FR-014) and the one-night calendar bar
  (FR-021). The coordinator approved part C and the eight fixes on 2026-12-22 and reviews the
  one-night bar's screenshot with the PR
- [x] T031 Lighthouse: `lighthouserc.json` checks CLS, TBT and accessibility on the four signed-in
  pages (`/es/home`, `/es/properties`, `/es/properties/new`, a house's guide) and every check on
  the other seven. With no API, these four pages' LCP was the shell's first paint and is now
  FR-015's retry message. `docs/architecture/performance.md` §6.2 records the exception and the
  measured signed-in numbers; the founder waived G-13 for those four pages on 2026-12-22
- [x] T018 CI's verify job, in order, on the final commit: every step passed on 6b3deb99, the
  head #152 merged as 2ca2fce1 (checked in spec 042)

## Phase 5: User Story 4, a workspace with houses opens Inicio (added 2026-12-23)

- [x] T032 [US4] `hostStart` in `apps/portal/lib/no-workspace.ts` and
  `components/start-redirect.tsx`: the first house of the current workspace, read at the same time
  as the onboarding answer, sends anyone to Inicio; a failed read counts as no house (FR-029).
  Tests: `apps/portal/test/no-workspace.test.ts` (each answer with and without a house, failed
  reads, an answer that doesn't wait for the houses) and `e2e/specs/start-with-houses.spec.ts` (an
  owner with a house, then with only a removed one; an Administrador invited to a workspace with
  houses; a new account). Records: spec 001 FR-024, `docs/qa/manual/20-publicas.md` and
  `30-anfitrion.md`

## Follow-ups

- The signed-in Lighthouse run and bringing those four pages under 2.5 s: moved to spec 042
  (`specs/042-host-page-speed`); any change to the target is the founder's decision
  (implementation plan §2.5; performance.md §6.2; plan.md Complexity Tracking).
- The old calendar filter key `guidesk.calendar.filters`: removed on load by spec 042 FR-012
  (auditor's NIT on #152).
