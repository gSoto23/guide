# Tasks: The reservation page, the partners' feedback, and sharing the guide with the group (044)

**Input**: [spec.md](spec.md), [plan.md](plan.md), the coordinator's brief of 2026-12-27 and the
auditor's conditions.

## Phase 1: User Story 1, the reservation page (P1)

- [x] T001 [US1] Where a stay stands, in the house's time zone, in `packages/domain/src/properties/stays.ts`, returned by `apps/api/src/calendar/calendar.service.ts` (FR-A01)
- [x] T002 [US1] The header, dates card, extras, guide card and code card in `apps/portal/components/calendar/stay-view.tsx`, two columns on a computer (FR-A01 to FR-A06)
- [x] T003 [US1] «Copiar enlace» and «Mensaje» through `components/share/stay-link-copy.tsx`, shared with the Share screen (FR-A04)
- [x] T004 [US1] Tests: `apps/portal/test/stay-view.test.ts`, `packages/domain/test/properties/stays.test.ts` (Costa Rica and Madrid around midnight), `e2e/specs/stay-page.spec.ts` (es and en, 390 and 1280 px, axe)

## Phase 2: User Story 2, the interview and the location (P1)

- [x] T005 [US2] The entry code as one choice whose label follows it, in `apps/portal/components/guide/code-kind.tsx`, used by the interview, «Campos protegidos» and the found-code step (FR-B02)
- [x] T006 [US2] The Wi-Fi as one question with the network prefilled; the house's network covers its topic (`packages/domain/src/guides/topics.ts`, `completeness.ts`; `apps/api/src/interviews/interviews.service.ts`) (FR-B01)
- [x] T007 [US2] `POST /properties/:id/house/code` and `POST …/house/code/saved` in `apps/api/src/house/` with the locked-field write guards, the row locked, the access method derived (`accessMethodAfter`) (FR-B05 to FR-B07)
- [x] T008 [US2] Door, alarm and «Otro» codes with `placeInDraft` in `apps/api/src/locked-fields/locked-fields.service.ts`; `guestsSee` in «Campos protegidos» (FR-B08)
- [x] T009 [US2] «Usarlo en la llegada» on the house page, `apps/portal/components/properties/house-data-form.tsx` (FR-B07)
- [x] T010 [US2] «Usar mi ubicación actual», «Usar enlace» and the no-point answer in `apps/portal/components/properties/map-picker.tsx`, `apps/api/src/maps/maps.controller.ts`, `packages/domain/src/maps/read-link.ts` (FR-B03, FR-B09)
- [x] T011 [US2] Full page loads to the picker routes, and `apps/portal/test/picker-links.test.ts` (FR-B04)
- [x] T012 [US2] Tests: `apps/api/test/integration/house-code.test.ts` (every role, 404s, no trace of a value), `maps-link.test.ts`, `e2e/specs/interview-codes.spec.ts` (each kind from the interview to the guest)

## Phase 3: User Story 3, sharing the guide with the group (P2)

- [x] T013 [US3] `guide_session.opened_by` (migration 0074) and the origin rules in `apps/api/src/guest/sessions.service.ts` (FR-C05)
- [x] T014 [US3] `POST /v1/guest/share-link` in `apps/api/src/guest/share-link.service.ts`; `GuestGuide.share` (FR-C04, FR-C06)
- [x] T015 [US3] The row and sheet in `packages/guest-ui/src/components/share.tsx`, on the home and Beneficios; the preview draws the row inactive (FR-C01, FR-C02, FR-C06)
- [x] T016 [US3] The page script fetches the link when the sheet opens, shares or copies it, keeps it only in memory, and hides the row offline (`apps/guide/src/client/guide.ts`) (FR-C02, FR-C03)
- [x] T017 [US3] Tests: `apps/api/test/integration/guest-share-link.test.ts`, the guide's page and service-worker tests, an e2e with two devices sharing one stay's points

## Phase 4: User Story 4, the iPhone map (P2)

- [x] T018 [US4] Replace the frame with a copy that has `src` and `referrerpolicy` in `openSheet()` and `wireMap()` (FR-E01)
- [x] T019 [US4] A WebKit e2e with Google stubbed: the referrer is the guide's origin, for the sheet and for offline → online

## Phase 5: Part D, follow-ups after #155

- [x] T020 Every guest route listed with its gate; the ungated device lookup renamed (FR-D01)
- [x] T021 The stay-windows matrix covers the media route and verify (FR-D02)
- [x] T022 A Benefits-only first open is not counted (FR-D03)
- [x] T023 The unused code-extension grant, policy and range check removed (FR-D04)
- [x] T024 The guide editor's flaky layout sweep explained and fixed (FR-D05)

## Phase 6: Polish

- [x] T025 Docs: `docs/architecture/security.md` (SEC-01, SEC-02, change log), the threat model («a group member forwards the link»), the `stay-link-secrets.ts` header, the maps and house contract notes
- [x] T026 Full checks: API suite, lint, knip, `lint:rls`, portal and guide tests, the guide size check, e2e
- [x] T027 Screenshots to the coordinator (`shots-044/`), then one PR
