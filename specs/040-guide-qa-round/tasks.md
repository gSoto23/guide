# Tasks: The guest guide's QA round (040)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: Reproduce (item 9)

- [x] T001 Reproduce the ✕ box and the missing map in the iOS Simulator (iPhone 17 Pro, iOS 26.5)
  with the fixture guide and a placeholder maps key; record the results in spec.md Part A

## Phase 2: User Story 1, sheets open cleanly (P1)

- [x] T002 [US1] `showSheet()` in `apps/guide/src/client/guide.ts` opens a sheet and focuses its
  title; the home rows, the extras request and `#pedir` use it
- [x] T003 [US1] `createBenefits()` in `apps/guide/src/client/benefits.ts` takes `showSheet`; the
  code and «¿Falta una compra?» sheets use it
- [x] T004 [US1] `packages/guest-ui/styles/guide.css`: `.sheet-title:focus` shows no outline;
  `.sheet-close:focus-visible` has a round ring
- [x] T005 [US1] Browser tests: `e2e/specs/guide-v2.spec.ts` checks the title's focus, Tab to
  «Cerrar» and its round ring; `benefits-guide`, `benefits-points` and `bookings-guest` check the
  title's focus

## Phase 3: User Story 2, the saved copy's map (P2)

- [x] T006 [US2] `wireMap()` in `apps/guide/src/client/guide.ts` loads frames at page load when
  online, skipping unopened sheets. The browser specs run without a maps key, so no frame is drawn
  there; checked by hand in Chromium by loading «Llegada» as the worker's saved copy (frames with
  `data-src`) while online: the frame got its `src` and showed

## Phase 4: Part B, the old directions link

- [x] T007 Remove `links.directions` from `packages/contracts/src/benefits.ts`,
  `apps/api/src/benefits/benefits-read.service.ts`, `apps/api/test/integration/guest-benefits.test.ts`
  and `apps/guide/src/fixtures/guide.ts`; note the removal in 038's contract and research

## Phase 4b: Part C, the stage reset (moved from 039)

- [x] T011 [US3] `packages/db/src/stage-reset.ts`, `packages/db/src/cli/reset.ts`, the `reset`
  script, and `packages/db/test/integration/stage-reset.test.ts` (6 of 6 on this branch's schema)
- [ ] T012 [US3] Design of FR-C04 and FR-C05 to the auditor; build after its review
- [ ] T013 [US3] `scripts/aws-task.sh` runs the reset as a worker task; README command row

## Phase 5: Polish

- [x] T008 Re-check in the iOS Simulator: no box around the ✕; the keyboard path in Chromium
- [x] T009 Gates: typecheck, lint, format, knip, the guide's size check, the guest-benefits API
  test, and the changed browser specs in Linux Chromium (guide-v2, benefits-guide, benefits-points,
  bookings-guest, bookings-guest-status, bookings-after, guest-requests-email, requests-whatsapp,
  guest-us1, guest-us2, guest-us3, guest-us5, a11y, guide-preview: all pass)
- [ ] T010 Ask the coordinator whether the founder saw «Sin conexión. Copia guardada de las …»
  when the map was missing; add a requirement here if the answer shows another cause
