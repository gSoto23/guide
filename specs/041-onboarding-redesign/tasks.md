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

## Phase 3: Tests and records

- [x] T013 Unit tests: `apps/portal/test/no-workspace.test.ts` (the redirect order),
  `onboarding.test.ts` (the body), `workspace-gate.test.ts` (the empty state for each account, the
  retry, the shell's mark)
- [x] T014 Browser tests: `e2e/specs/onboarding-no-workspace.spec.ts` (each account type, keyboard,
  axe and no sideways scroll at 390, 768 and 1280 px); onboarding and the empty state in the layout
  sweep; `us1-signup`, `us5-lifecycle` and `desktop-layout` follow the new screens
- [x] T015 Amend spec 001 FR-005, FR-007, FR-024 and its «Last workspace removed» edge case
- [ ] T016 Screenshots in Spanish and English at 390 and 1280 px for the coordinator's review
- [ ] T017 Fixes from the coordinator's review and staging checks, in this same change
- [ ] T018 CI's verify job, in order, on the final commit
