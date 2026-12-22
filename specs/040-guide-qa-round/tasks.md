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

- [x] T011 [US3] `packages/db/src/stage-reset.ts` and
  `packages/db/test/integration/stage-reset.test.ts`
- [x] T012 [US3] Design D4 reviewed by the auditor; `--keep-sha256`, the queued jobs, the
  confirmation (`parseConfirmation`, `closeEnough`), 5-minute statement timeout; the command in
  `apps/worker/src/cli/reset.ts` (the db package's command removed); `S3PrefixSweeper` and
  `LocalPrefixSweeper` in `packages/integrations/src/storage/sweep.ts` with
  `packages/integrations/test/sweep.test.ts`; stage-reset tests 10 of 10
- [x] T013 [US3] `scripts/aws-task.sh <stage> reset` runs on the worker's task definition; the
  non-production list and versioning permissions in `infra/services.ts`; README command row

## Phase 4c: Part D, the stay's days in Check-in (item 17)

- [x] T014 `stayDay()` and `stayEnds()` in `packages/domain/src/time-text.ts`; the inside view
  state carries the stay's dates (`packages/guest-ui/src/view-state.ts`)
- [x] T015 The Check-in row and sheet in `packages/guest-ui/src/components/arrival.tsx`, filled by
  `stayDays()` in `apps/guide/src/client/guide.ts`; «Tu estadía» removed from `pages.tsx` and both
  catalogs; the preview's sample stay in `guest-frame.tsx`
- [x] T016 Unit tests (`states.test.tsx`, `pages.test.tsx`, `guide-preview.test.ts`) and browser
  specs (guest-us2, guide-preview, a11y, guide-v2: all pass in Linux Chromium)

## Phase 4d: Part E, platform icons in the calendar (item 16)

- [x] T017 The two cleaned files in `packages/ui/assets/platforms/`, `PLATFORM_MARKS`,
  `PlatformMark` and `packages/ui/test/platform-marks.test.tsx`; ADR-0011 amendment 2026-12-21
- [x] T018 `monthWeeks()` in `apps/portal/lib/calendar.ts` replaces `staysOn()`, with tests
- [x] T019 `calendar-view.tsx`, `calendar-legend.tsx`, `calendar-filters.tsx` and `stays-list.tsx`;
  the source keys removed from both catalogs
- [x] T020 Browser specs calendar, house-calendars and properties-us3-calendar in Linux Chromium (all pass)

## Phase 4e: Part F, a block's page (drawing 2-bloques)

- [x] T021 `blockParts`, `BlockGroup`, `BlockSteps`, `BlockMedia` and `AskCard` in
  `packages/guest-ui/src/components/content.tsx`; compact steps and the PDF badge
- [x] T022 `GuestSection` and `MoreOfGuide` in `packages/guest-ui/src/pages.tsx`; `WifiDetails`
  exported from `arrival.tsx`; `CopyPassword` and its texts removed; `block.*`, `item.askTitle`
  and `item.askSub` in both guest catalogs
- [x] T023 `guide.css`: the block band, the steps card, the assistant card and the two-column grid
- [x] T024 Page tests in `apps/guide/test/pages.test.tsx`; browser specs guide-v2, guest-us1,
  guest-handoff, layout-sweep, guide-desktop, guide-preview, benefits-guide and a11y in Linux
  Chromium (all pass); an icon copy button keeps its icon and shows a check while it says
  «Copiado»

## Phase 4f: Part G, the media sweep (audit finding)

- [x] T025 `infra/services.ts`: list under `media/` for the worker and the API, delete under
  `media/` for the API, on every stage
- [x] T026 `apps/worker/src/jobs/retention.ts`: each rule a step; `RetentionStepsFailed`; a test in
  `apps/worker/test/integration/retention.test.ts` (29 of 29)

## Phase 4g: Part H, the house link with Airbnb's confirmation code (design D2, option A)

- [x] T027 [US4] Migration `0068_reservation_lookup` (index on the stay's reference);
  `airbnbReference()` and `STAY_LINK_DEVICE_LIMIT` (30) in `packages/domain/src/guest/links.ts`;
  `houseView()`, `reservationExchangeSchema` and the guide's `access` in
  `packages/contracts/src/guest.ts`
- [x] T028 [US4] `GuestReservations` (`apps/api/src/guest/reservations.service.ts`): the lookup in
  one house, the same «waiting» for every miss, the guest refresh of the Airbnb calendars (6 per
  house per day), 60 lookups per address per hour (30 until the review of PR 150); `GuestSessions.open` shared with the stay link
- [x] T029 [US5] The API decides from the session row: the house view without a session; extras and
  Benefits refuse; a chat message needs a session; `private, no-store` on every session route
- [x] T030 [US5] The guide server forwards only the session cookie (`apps/guide/src/api-client.ts`),
  serves the opening page for `?r=` before any redirect, sends every guide page `private, no-store`
  and marks the offline copy (`x-guidesk-offline`); the service worker keeps only marked pages and
  forgets the house on «ended»; `apps/guide/src/client/reservation.ts` runs the lookup
- [x] T031 [US5] The house view's home (`HouseNotice`, the opening status) in
  `packages/guest-ui/src/pages.tsx`; the open is counted once the page knows which guide it is; an
  ended session shows «Esta estadía ya terminó» on the house
- [x] T032 [US6] Compartir: «Mensaje automático» with the Airbnb, Booking.com and Vrbo tabs,
  «Enlace de la casa», «Reservas» with «Lista · Abre con el código de reserva»
  (`ShareStay.opensWithReservation`); the domain's message template ends in `?r=` and the field
- [x] T033 API tests (`reservation-link.test.ts` and the guest suites with `houseSession`), guide
  tests (`house-link.test.ts` lists every route both ways, `client-reservation.test.ts`), portal
  tests (`share-screen.test.ts`), and the browser specs that opened the whole guide from the house
  link now use a stay's link; `house-link-reservation.spec.ts` runs the whole path
- [x] T034 Docs: the risk row in `docs/architecture/security.md` §6, SEC-01 and SEC-22 notes,
  ADR-0016 (Accepted: the founder's written acceptance came on 2026-12-21) and the ADR-0014
  amendment

## Phase 4h: Part I, the TV screen (design D3, C1 to C4)

- [X] T035 [US8] Migration `0069_tv_screen` (`tv_screen`, `tv_screen_device`, RLS and grants as
  `stay_link`); the TV link, its ticket and the TV's stay in `packages/domain/src/guest/tv.ts`; the
  share and guest contracts
- [X] T036 [US8] Compartir's TV routes in `apps/api/src/share/tv-screens.service.ts`: copy, change,
  open the window, list and «Quitar», each with its security event
- [X] T037 [US7] The guest TV routes in `apps/api/src/guest/tv.service.ts`: view, pair, image (sharp,
  kept 60 s per screen) and the ticket exchange; the limits; `GuestSessions.linkFor` shared with the
  reservation path
- [X] T038 [US7] The guide's `/tv/<link>` page and form, `/tv/<link>.png` and `/t/<ticket>`
- [X] T039 [US8] Compartir's «Pantalla del televisor» card; the QR download, the poster page and their
  texts, styles and tests go
- [X] T040 Tests: the pairing rules (first pairing, window, one per window, 5 under a race, «Quitar»,
  «Cambiar enlace», never on a GET), the ticket, the limits and the image (API); the page and routes
  (guide); the card (portal); `tv-screen.spec.ts` in Linux Chromium
- [X] T041 Docs: SEC-01 note and the TV row in `docs/architecture/security.md`
- [X] T042 The review of PR 150: TV QR tickets in their own bucket (`guest-tv-ticket`), both
  exchanges and the reservation lookups at 60 per address per hour, and the workspace filter in
  `linkFor`'s lost-race query

## Phase 5: Polish

- [x] T008 Re-check in the iOS Simulator: no box around the ✕; the keyboard path in Chromium
- [x] T009 Gates: typecheck, lint, format, knip, the guide's size check, the guest-benefits API
  test, and the changed browser specs in Linux Chromium (guide-v2, benefits-guide, benefits-points,
  bookings-guest, bookings-guest-status, bookings-after, guest-requests-email, requests-whatsapp,
  guest-us1, guest-us2, guest-us3, guest-us5, a11y, guide-preview: all pass)
- [X] T010 Ask the coordinator whether the founder saw «Sin conexión. Copia guardada de las …»
  when the map was missing; add a requirement here if the answer shows another cause. Answered
  2026-12-21: the map loads on the founder's iPhone at c7fac57 (fix confirmed); the banner wasn't
  mentioned, so the cause stays unconfirmed and no requirement is added
