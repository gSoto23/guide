# Tasks: UX V2b, part 1: the calendar, long forms and portal details (036a)

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md)

## Phase 1: Setup

- [X] T001 Spec, plan, research, data model, quickstart and tasks in `specs/036a-ux-v2b-portal/`; the 036b spec beside it; questions for 036b sent to the coordinator

## Phase 2: Foundational (shared pieces)

- [X] T002 [P] `packages/domain/src/auth/device.ts` `deviceParts(userAgent)` with tests in `packages/domain/test/auth/device.test.ts`; `apps/api/src/auth/device.service.ts` builds its label from it and `apps/api/src/auth/user-agent.ts` is deleted
- [X] T003 [P] `SaveBar` and `FormSection` in `apps/portal/components/{save-bar,form-section}.tsx` with their CSS (sticky bottom above the phone tab bar, `scroll-padding-bottom`; `17.5rem 1fr` from 1024 px, white card on phone)
- [X] T004 [P] `.link-row`, `.icon-button`, `.field-short` and the container-query stacking for `.facts-list` and `.channel-summary` in `apps/portal/app/globals.css`

## Phase 3: User Story 1 – the month fits on desktop (P1)

- [X] T005 [US1] Tests first in `apps/portal/test/calendar-helpers.test.ts`: month labels for the slot (es and en), weekday initials, weekend days
- [X] T006 [US1] `components/calendar/month-bar.tsx`: chevron icon buttons, the stacked month slot with `aria-live`, «Hoy» in a kept slot (R2); wire into `calendar-view.tsx` and align the toolbar's bottom line
- [X] T007 [US1] Timeline and month grid in `calendar-view.tsx` and CSS: flexible day columns from 1280 px, own scroll with a sticky house column below, weekday initials, weekend shading, today, one-line names with «…», the CSS tooltip with full details (R1)
- [X] T008 [US1] `components/calendar/calendar-legend.tsx` under the grid; catalog strings for the legend and tooltip in es and en

## Phase 4: User Story 2 – the phone calendar (P1)

- [X] T009 [US2] Tests first in `calendar-helpers.test.ts`: `agenda()` lists arrivals and departures only, departures first, one «En casa» for a whole-month stay, nothing for days between
- [X] T010 [US2] `lib/calendar.ts` `agenda()` and the phone view: scroll to today or the next entry, rows at least 44 pt, marks as `.calendar-tag` text chips (R3)
- [X] T011 [US2] `components/calendar/calendar-filters.tsx`: the «Filtros» sheet with the count; the inline filters stay on desktop; delete `calendar.continues`
- [X] T012 [US1][US2] `e2e/specs/calendar.spec.ts`: desktop fit at 1280 and 1440 px, ellipsis and tooltip, legend, the arrows' positions across months in es and en, «Hoy»; phone list, today in view, the sheet; axe at 390 and 1280 px

## Phase 5: User Story 3 – Ajustes as an index (P2)

- [X] T013 [US3] Tests first in `apps/portal/test/settings-sections.test.ts`: sections by role, paths, the anchor forwarding
- [X] T014 [US3] `lib/settings-sections.ts`, `SettingsList`, `SettingsFrame` (the sidebar from 1024 px), `SettingsIndex` (replaces `settings-view.tsx` and its cards CSS) and `SettingsSectionPage`; pages `settings/{assistant,plan,members}/page.tsx` with `PageHeader` back to Ajustes; Cuenta and Seguridad in the frame
- [X] T015 [US3] Delete the three anchor redirects in `lib/redirects.ts` (tests in `apps/portal/test/redirects.test.ts`); links that opened `/settings#…` now open the section pages (Extras, plan banner, home, analytics)
- [X] T016 [US3] «Asistente» uses `SaveBar`; update `e2e/specs/{settings,settings-us3,settings-us4,requests-channel-settings}.spec.ts` and others that open `#asistente`, `#plan` or `#equipo`

## Phase 6: User Story 4 – «Datos» in sections (P2)

- [X] T017 [US4] `house-data-form.tsx` with `FormSection` per part and `SaveBar`; the page at the standard width; `e2e/specs/house-data.spec.ts` saves from the bar at 390 and 1440 px

## Phase 7: User Story 5 – the guide editor (P2)

- [X] T018 [US5] `media-upload.tsx` without `span.file-buttons`; errors reported to the parent; `add-to-block.tsx` grid; `block-editor.tsx` cover controls; listing-input keeps its own two-button row
- [X] T019 [US5] Text toolbar one sideways-scrolling row on phone with a fade; «Ayuda con IA» alignment; `e2e/specs/guide-us1.spec.ts` checks equal button widths at 390 and 1440 px

## Phase 8: User Story 6 – the property summary (P2)

- [X] T020 [US6] `property-facts.tsx` header before the cover; `property-cover.tsx` «Editar foto» sheet; `e2e/specs/photos.spec.ts` uses the sheet
- [X] T021 [US6] `setup-steps.tsx` collapsed «N de 4 listos» with the next action

## Phase 9: User Story 7 – portal details (P3)

- [X] T022 [US7] D-12 and M-16: stacked lists in narrow asides (`property-summary-cards.tsx`, `channel-settings-card.tsx`), `.link-row` on stand-alone links
- [X] T023 [US7] M-19: `security-settings.tsx` device names, last active, order, bulk sign-out first, passkey dates; tests in `apps/portal/test/security-settings.test.ts`; `e2e/specs/us2-security.spec.ts`
- [X] T024 [US7] M-20: `start-options.tsx` recommendation by width; M-22: `step-up-dialog.tsx` and `admin/admin-gate.tsx`; tests in `apps/portal/test/step-up.test.ts`
- [X] T025 [US7] D-21: `admin/business-form.tsx` and `address-fields.tsx` widths, hints, primary «Guardar»
- [X] T026 [US7] `e2e/specs/layout-sweep.spec.ts`: add /properties/new, /admin/businesses/new and the settings section pages

## Phase 10: Polish

- [X] T027 Delete replaced code (plan §2.2): the settings cards CSS, `span.file-buttons` use, the agenda's in-progress rows, unused catalog keys; `pnpm knip` green
- [X] T028 Fast gates, the changed-area tests, the portal build and `pnpm bundle:check`, the e2e specs in quickstart.md
- [X] T029 Docs: `docs/ux/design-system.md` (month bar, save bar, form section, link row, settings index); the review findings closed in 036a listed in the PR; status note and memory

## Staging follow-up (2026-12-15)

- [X] T030 [US1] D-04 at a 1280 px window (1224 px viewport): the house column flexes from 8 to 10rem and the days keep 24 px, so the month fits without sideways scroll; `e2e/specs/layout-sweep.spec.ts` asserts no sideways scroll in the calendar at 1224 and 1280 px (run in Linux Chromium)
- [X] T031 [US1] Founder, staging 2026-12-15: the legend's marks show on every stay bar. The name is cut first and the marks stay at the bar's right; a short bar shows the name's first letters and the first mark, the shortest a dot (`calendar-view.tsx`, `globals.css`); `e2e/specs/calendar.spec.ts` checks every bar with marks shows one inside its box at 1224, 1280 and 1440 px
