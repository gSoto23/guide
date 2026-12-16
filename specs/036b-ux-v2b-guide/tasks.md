# Tasks: UX V2b, part 2: the guest guide and public pages (036b)

**Input**: `specs/036b-ux-v2b-guide/` (spec.md, plan.md, research.md R1–R11, data-model.md,
quickstart.md)

**Tests**: written first in each story (constitution V): unit tests for helpers and components, and
e2e with axe for each story.

**Order** (R11): the founder's stories first (US6, US7), then US1, US2, US3, US4 and US5. The
guide's size gate runs at the end of every story.

## Phase 1: Setup

- [X] T001 Confirm the guide's size baseline with `pnpm --filter @guidesk/guide build && pnpm --filter @guidesk/guide size:check`, and record guide.js gzip bytes in the PR body as the starting point (R11)
- [X] T002 [P] Add fixture data for the new parts in `apps/guide/src/fixtures/guide.ts`: times, a keybox row, Wi-Fi with a long network name «CasaDemoCompleta», a pin and zone, an active house code, and businesses at 5, 30 and 80 km with one category empty under 10 km

## Phase 2: Foundational (blocks the guide stories)

- [X] T003 Move `Sheet` from `apps/guide/src/pages/benefits-pages.tsx` to `packages/guest-ui/src/components/sheet.tsx`, export it from `packages/guest-ui/src/index.ts`, and update its uses (benefits-pages 156, 299, 491, 644); the guide copy is deleted (R2)
- [X] T004 [P] Move `wholeWords` from `packages/guest-ui/src/components/home.tsx` to `packages/guest-ui/src/components/text.tsx` and export it; keep `brand.test.tsx` passing (R3)
- [X] T005 [P] Write the e2e helper `expectWholeWords(page, selector)` in `e2e/helpers/text.ts`: per text node, a `Range` per word with exactly one client rect, and no element under the selector with content wider than its box (R3, SC-007)

## Phase 3: User Story 6 - Arrival and the code at a glance (Priority: P1, founder GH-1, GH-2, GH-5, GH-6)

**Goal**: under the cover, the «Llegada» block with three rows that open sheets, and the shared green code block; nothing cut.

**Independent Test**: spec US6, at 390 and 1440 px, with a stay link and with a property link.

### Tests for User Story 6

- [X] T006 [P] [US6] Unit tests in `packages/guest-ui/test/arrival.test.tsx`:
  - `arrivalSummaries` (FR-033): times, method fallback, network, the «Contraseña» fallback, zone, the address-line fallback;
  - no code or password in any summary (AC-SEC-003);
  - rows left out when empty, and the block left out when all three are;
  - the `<details open>` markup, and each row's `href` and `data-sheet`.
- [X] T007 [P] [US6] Unit tests in `packages/guest-ui/test/benefits-code-card.test.tsx`: `BenefitsCodeCard` in its four states renders the label «Tu código de Beneficios», the code, «Válido hasta», the QR link with `data-sheet="code-sheet"`, the points line and its own sheet; there is no «Canjear puntos» without a stay
- [X] T008 [P] [US6] Unit tests in `apps/guide/test/pages.test.tsx` (update):
  - the home renders `.home-top` with ArrivalBlock and BenefitsCodeCard, and the three sheets;
  - the map `iframe` in the «Cómo llegar» sheet has `data-src` and no `src`;
  - the «Llegada» page renders the three parts with the map `src`;
  - `CopyButton` is icon-only with its `aria-label`;
  - the old `.arrival` and BenefitsHomeCard assertions are removed.
- [X] T009 [P] [US6] e2e in `e2e/specs/guide-v2.spec.ts` (its home test rewritten, so no new house setup):
  - at 390 and 1440 px: the rows and summaries, each sheet's content, focus in, Esc and ✕ returning focus to the row, copying the Wi-Fi password, folding the block;
  - the code block and its QR sheet;
  - `expectWholeWords` on the home and each open sheet («CasaDemoCompleta», English «Check-out by 10:00»);
  - no request to `www.google.com` before «Cómo llegar» opens (AC-SEC-004);
  - side by side at 1440 px, stacked at 390 px;
  - with JavaScript off, a row opens the «Llegada» page at its part;
  - axe on the home and with each sheet open.

### Implementation for User Story 6

- [X] T010 [US6] `packages/guest-ui/src/components/arrival.tsx`:
  - `arrivalSummaries(guide, t)` and `ArrivalBlock` (`<details class="arrival" open>` with a `<summary>` h2 «Llegada» and the three row links);
  - `CheckInDetails`, `WifiDetails` and `DirectionsDetails`, reshaped from `CheckInCard`, `WifiCell` and `AddressCard` in `home.tsx`; the old three are deleted once nothing uses them;
  - `ArrivalSheets`, the three `Sheet`s with ids `arrival-checkin`, `arrival-wifi` and `arrival-directions`;
  - the map frame in the sheet takes `data-src` (R1).
- [X] T011 [US6] `packages/guest-ui/src/components/benefits.tsx`: `BenefitsCodeCard` from the «Beneficios» page's `.code-card` section, with its QR `Sheet`; delete `BenefitsHomeCard` (R2, FR-037)
- [X] T012 [US6] `packages/guest-ui/src/pages.tsx` `GuestHome`: the cover, `StayCard`, `div.home-top` (ArrivalBlock, then BenefitsCodeCard with «Ver comercios ›»), `ArrivalSheets`, the tiles, the extras row and install; delete the `.arrival` wrapper (FR-032, FR-038)
- [X] T013 [US6] `apps/guide/src/pages/benefits-pages.tsx`: «Beneficios» uses `BenefitsCodeCard`, and the inline code section and its sheet markup are deleted
- [X] T014 [US6] `apps/guide/src/handler.tsx` and `apps/guide/src/pages/guide-pages.tsx`: the «Llegada» page `GET /g/{id}/{lang}/arrival` (`ArrivalPage`), with the home's checks and cache header; it redirects home when the three parts are empty; add the route to `router.test.ts`
- [X] T015 [US6] `packages/guest-ui/src/components/home.tsx`: `CopyButton` becomes icon-only (`button.copy-icon`, 44×44 px, the same `aria-label`s); update `emergency.tsx`'s use (R3)
- [X] T016 [US6] `apps/guide/src/client/guide.ts`:
  - on a sheet's first open, copy `data-src` to `src` for its iframe;
  - keep `wireSheets` for `a[data-sheet]` (`outOfStay()` goes in T050).
- [X] T017 [US6] `packages/guest-ui/styles/guide.css`:
  - `.home-top` (one column, two from 64rem);
  - `.arrival` (the summary as a 44 px heading button with a chevron that turns, `ul.group` rows);
  - the value row `grid-template-columns: minmax(0, 1fr) auto`;
  - `overflow-wrap: break-word` with `min-width: 0` instead of `anywhere` on the values (R3);
  - `.copy-icon`;
  - `html:has(dialog.sheet[open]) { overflow: hidden }`;
  - delete the `.arrival` grid, `.arrival-side`, `.copy-inline` and the BenefitsHomeCard rules.
- [X] T018 [US6] Catalogs `packages/i18n/messages/guest.{es,en}.json`: `arrival.title` «Llegada»/«Arrival», `arrival.checkin`, `arrival.wifi`, `arrival.directions`, `arrival.network` «Red {name}»/«Network {name}», `arrival.password` «Contraseña»/«Password», `arrival.pageTitle`; remove unused keys (`checkIn.title` if unused)
- [X] T019 [US6] The host's preview: in `apps/portal/components/guide/preview/guest-frame.tsx` and `apps/portal/lib/guide/preview-target.ts`, a click on `[data-sheet]` opens that dialog inside the preview document and `[data-close]` closes it; update `apps/portal/test/guide-preview.test.ts` and `e2e/specs/guide-preview.spec.ts` (the «Llegada» rows open their sheets; the QR sheet shows the sample code)
- [X] T020 [US6] Update the e2e specs that read the old home: `guide-v2.spec.ts` (the «Instrucciones de check-in» region, Copiar, pills), `guest-us1.spec.ts`, `brand-shell.spec.ts`; run the guide size gate

**Checkpoint**: US6 is complete on its own; the home's first screen is the founder's.

---

## Phase 4: User Story 7 - Logo buttons under the map and the Guidesk icon (Priority: P2, founder GH-3, GH-4)

**Goal**: the map apps as logo buttons per V2b-3; the Selva icon reaches every tab.

**Independent Test**: spec US7.

### Tests for User Story 7

- [X] T021 [P] [US7] Unit tests in `packages/guest-ui/test/map-links.test.tsx`: three links with the spoken names, at least 44×44 px by class, `rel="noopener noreferrer"`, Uber only with `uberUrl`, and «Uber» as text while it has no mark
- [X] T022 [P] [US7] Unit tests in `packages/ui/test/map-marks.test.tsx`: every filled slot of `MAP_MARKS` holds its file's bytes unchanged (a `data:image/svg+xml;base64,` address), and the file is self-contained (no script, handler, embedded content or outside reference; internal `#` references only); every file in `assets/maps/` has a slot; a filled slot draws a 44 px image with an empty text alternative, and an empty one draws nothing (`MapLinks` then shows the name)
- [X] T023 [P] [US7] Unit tests in `apps/guide/test/router.test.ts` and `apps/guide/test/headers.test.ts`: the page head and the manifest point at hashed icon names that exist in the build; `/assets/*` icons are immutable; `/icons/*` is revalidated; `sw-rules` no longer marks `/icons/` static

### Implementation for User Story 7

- [X] T024 [US7] `packages/guest-ui/src/components/map-links.tsx`: `MapLinks` replaces `MapPills` in the «Cómo llegar» sheet, the «Llegada» page and the address fact (`content.tsx`); delete `MapPills` and the `.pills`/`.pill` CSS that only it used; catalogs `maps.google` «Abrir en Google Maps», `maps.waze` «Abrir en Waze», `maps.uber` «Pedir un Uber» (es and en) (R4, FR-040)
- [X] T025 [US7] **V2b-3 = B, merge gate (the founder's files):** the slots are built first: `MAP_MARKS` in `packages/ui/src/brands/map-marks.ts` and `MapMark` in `map-mark.tsx` (one entry per brand), with `MapLinks` showing the mark when its slot is filled and the name as text otherwise. Then the founder's Google Maps, Waze and Uber files (from SVG Repo, founder decision 2026-12-15) go byte for byte to `packages/ui/assets/maps/google-maps.svg`, `waze.svg` and `uber.svg`, and their bytes fill the slots, drawn as one row of 44 px tiles with the same corners and 1 px ring (the Google Maps pin and Waze's glyph on a white tile, Uber's own black tile)
- [X] T026 [US7] `docs/architecture/adr/0011-google-maps-recorded-third-party-exception.md`: a dated amendment (GH-3, V2b-3 = B) recording the marks, their sources and terms (the founder's files), Uber's use without approval as a risk, and that C23 is superseded
- [X] T027 [US7] `apps/guide/scripts/build-assets.ts`, `apps/guide/src/assets.ts`, `apps/guide/src/components/layout.tsx` and `apps/guide/src/handler.tsx`:
  - hash the five icons into `assets/{name}.{hash}.{ext}` and the manifest, with `Assets.icons`;
  - link the hashed favicon and Apple touch icon, and list hashed icons in `manifest()`;
  - serve the fixed `/icons/*` with `CACHE.revalidate` (R5, FR-041).
- [X] T028 [US7] `apps/guide/src/client/sw-rules.ts` (drop `/icons/` from static) and `apps/guide/src/client/sw.ts` (VERSION `v5`, with the reason in its comment); update `apps/guide/test/sw.test.ts`
- [X] T029 [US7] e2e: in `guide-v2.spec.ts`, the «Cómo llegar» sheet shows the map buttons with their spoken names, 44 px boxes and each mark as a loaded 44 px tile with no name as text; the page head's icon links match the manifest's names; run the guide size gate

**Checkpoint**: US6 and US7 together cover all six founder decisions.

---

## Phase 5: User Story 1 - Choosing a distance without losing your place (Priority: P1, decision 3)

**Goal**: the slider and the category chips filter in the page.

**Independent Test**: spec US1.

### Tests for User Story 1

- [X] T030 [P] [US1] Unit tests in `apps/guide/test/benefits-pages.test.tsx`:
  - `DistanceSlider` markup: the five stop links, the range input `hidden` with its name and `aria-valuetext`, the count line from `groups[].total`;
  - the chips' visible label;
  - `part=list` returns only `section[data-benefits-list]`, with the same checks and cache header;
  - an unknown `part` returns the full page;
  - `r=999` and `c=<script>` fall back and are never echoed (AC-SEC-002).
- [X] T031 [P] [US1] Unit tests in `apps/guide/test/client-benefits-filters.test.ts`: the addresses the filters ask for and write (`r` and `c` kept or cleared, no page number, the list part); the swap itself (no reload, no new history entry, focus kept, the remembered radius, the empty stop's «Ver hasta» moving the slider) is covered in the e2e (T032)
- [X] T032 [P] [US1] e2e `e2e/specs/benefits-guide.spec.ts` (update):
  - slider by mouse, touch and keyboard at 390 and 1440 px: no navigation, scroll position kept, focus kept, count line, `r=50` in the address;
  - a vertical swipe doesn't change the value;
  - the empty stop button;
  - category chips in the page;
  - JavaScript off uses the links;
  - replace the old `navigation "Distancia"` chip assertions.

### Implementation for User Story 1

- [X] T033 [US1] `packages/guest-ui/src/components/benefits.tsx`: `DistanceSlider` replaces `DistanceChips` (deleted). `CategoryChips` gets a visible label «Categoría» and `aria-labelledby` (R6, FR-001 to FR-004, FR-007)
- [X] T034 [US1] `apps/guide/src/handler.tsx` and `apps/guide/src/pages/benefits-pages.tsx`: `part=list` renders only the list section (`BenefitsList`) with the full page's checks; `EmptyScope`'s button names the next stop; the count line sums `groups[].total` (FR-002, FR-005, FR-006)
- [X] T035 [US1] `apps/guide/src/client/benefits-filters.ts` (its own module, imported by `guide.ts`):
  - reveal the range input;
  - `input` updates the value line, and `change` or a stop-link tap fetches `part=list` with an `AbortController`, parses with `DOMParser`, swaps the section and keeps scroll and focus;
  - `replaceState`; the retry line on failure;
  - the chips use the same path; `data-more` sets the chip fade.

  Delete the `location.replace` to the remembered radius in `guide.ts` if the swap now applies it in place.
- [X] T036 [US1] `packages/guest-ui/styles/guide.css`: `.distance` (the track, the 28 px thumb in a 44 px input, `touch-action: pan-y`, five evenly spaced labels, the unclipped focus ring), the chip label and the right-edge fade; delete the distance chip rules
- [X] T037 [US1] Catalogs `guest.{es,en}.json`: `benefits.distanceName` «Distancia desde la casa», `benefits.upTo` «Hasta {km} km» with `benefits.businessesOne`/`businessesOther` (the guest catalogs have no plurals), `benefits.tryRadius` «Ver hasta {km} km», `benefits.retry`, `benefits.categoryLabel`; remove `benefits.distanceChips` if unused; run the guide size gate (R11: if guide.js passes 14.5 KB, move the filter code into `benefits-filters.js`)

**Checkpoint**: «Beneficios» filters without reloading.

---

## Phase 6: User Story 2 - The guide on a desktop screen (Priority: P1, decision 4)

**Goal**: top bar, columns, the sticky discount card, chat as a side panel, gallery arrows, right-sized images.

**Independent Test**: spec US2.

### Tests for User Story 2

- [X] T038 [P] [US2] Unit tests in `apps/guide/test/pages.test.tsx` and `apps/guide/test/chat.test.ts` (the frame renders there with the guide's catalogs): `Bar` renders `nav.topnav` with the current page marked and `[data-ask]` Chat; `TabBar` uses `[data-ask]`; no `#ask` id is left
- [X] T039 [P] [US2] API tests `apps/api/test/integration/guest-benefits.test.ts` and `guest-guide-v2.test.ts`: network photos carry `smallUrl`, `width` and `height`; guest block photos carry `width` and `height`; `packages/guest-ui/test/image.test.ts` derives the small width from the 640 box (data-model.md)
- [X] T040 [P] [US2] e2e `e2e/specs/guide-desktop.spec.ts` (new):
  - at 1024 and 1440 px: the top bar with Inicio, Beneficios and Chat (Extras when the house has them), and no tab bar;
  - two-column «Beneficios»;
  - a business page in two columns with the discount card sticky;
  - the chat as a side panel with the page still scrollable and clickable, ≥ 600 px of page at 1024, Esc and ✕ returning focus;
  - at 390 px the phone layout and the tab bar stay.
  - The e2e businesses have no photos, so the gallery arrows are covered by `apps/guide/test/benefits-pages.test.tsx` and a browser check on the fixture server, and the `srcset` widths by `packages/guest-ui/test/image.test.ts` and `apps/guide/test/pages.test.tsx`.

### Implementation for User Story 2

- [X] T041 [US2] `packages/guest-ui/src/frame.tsx`: `nav.topnav` in `Bar` (from 64rem), `[data-ask]` on both Chat buttons, the `#ask` id removed; `GuestTab` gains "chat" for the current mark where needed
- [X] T042 [US2] `apps/guide/src/client/guide.ts` `wireAsk` and `apps/guide/src/client/chat.ts`:
  - bind every `[data-ask]`, and focus returns to the opener;
  - from 64rem, open with `show()` as a side panel, with `html.chat-open` and Esc by `keydown`;
  - below 64rem it stays modal;
  - update `apps/guide/test/chat.test.ts` and `e2e/helpers/guest.ts` `openChat`.
- [X] T043 [US2] `apps/guide/styles/chat.css` and `packages/guest-ui/styles/guide.css`:
  - from 64rem: `.topnav` shown and `.tabbar` hidden, `.main` 72rem;
  - `.business-list` and `.extras` in two columns;
  - the business page grid with the sticky discount card;
  - the chat panel (24rem, right, under the bar) and `html.chat-open` padding;
  - the floating tab bar pill from 48rem stays for tablets (48 to 64rem); from 64rem the tab bar is hidden.
- [X] T044 [US2] Gallery: `apps/guide/src/pages/benefits-pages.tsx` adds ‹ › buttons (`hidden`) around `.business-photos`; `guide.ts` reveals them and scrolls one photo; CSS shows them on `(hover: hover) and (min-width: 64rem)` (FR-012)
- [X] T045 [US2] Image widths:
  - `packages/contracts` (guest block photo `width`, `height`; network photo `smallUrl`, `width`, `height`; the small width follows from the 640 box);
  - `apps/api/src/benefits/benefits-read.service.ts` `photosOf` and the guest guide photo mapping;
  - `srcset` and `sizes` in `HeroImage`, the block image, the tiles, steps, `BusinessCard`, souvenirs, the extras list, the extra page and the gallery (R7, FR-013).
- [X] T046 [US2] Run the guide size gate and the Lighthouse run for the changed pages

**Checkpoint**: desktop layout done; phones unchanged.

---

## Phase 7: User Story 3 - Words and empty states that make sense (Priority: P2, package 9, decision 6)

**Goal**: the preview note, the inline chip, the business address and hours, «SOS», the wording, «Canjear puntos», the «Recomendaciones locales» link.

**Independent Test**: spec US3.

### Tests for User Story 3

- [X] T047 [P] [US3] Unit tests in `packages/domain/test/benefits/hours.test.ts`: `summarizeHours` groups matching days («Todos los días», «Lun–Vie 08:00–17:00 · Sáb 09:00–13:00 · Dom cerrado»), two ranges per day, `next` opens/closes today, tomorrow or a weekday, across midnight, in the house's time zone, and `null` without hours
- [X] T048 [P] [US3] Unit tests:
  - `packages/ui/test/guide-renderer.test.tsx`: one note after a paragraph with locked fields; `packages/guest-ui/test/states.test.tsx`: the inline locked chip inside a sentence and its `p.locked-note`;
  - `packages/guest-ui/test/states.test.tsx`: the out-of-stay note only in the preview;
  - `apps/guide/test/pages.test.tsx`: «SOS» on the emergency button, the «Recomendaciones locales» row, «Canjear puntos» with `data-benefits-stay hidden`.
- [X] T049 [P] [US3] e2e: `benefits-points.spec.ts` («Canjear puntos» hidden on the property link, shown on the stay link); `guide-v2.spec.ts` (no preview note on a property link, «SOS», the inline chip); a business page with address lines, map and «Abre mañana a las 07:00» in `benefits-guide.spec.ts`; a Spanish text sweep for «Benefits», «host» and «email» on guide pages (SC-003)

### Implementation for User Story 3

- [X] T050 [US3] `packages/guest-ui/src/pages.tsx` and `apps/guide/src/client/guide.ts`: the out-of-stay note renders only in the preview; delete `outOfStay()` and the guide's markup for it (FR-015)
- [X] T051 [US3] `packages/ui/src/guide-renderer/guide-document.tsx` and `packages/guest-ui/src/components/content.tsx`: `LockedChip` inline (a reveal button on a stay link), and `p.locked-note` after the paragraph; CSS `.locked-chip` (FR-016)
- [X] T052 [US3] `packages/domain/src/benefits/hours.ts` `summarizeHours`; `packages/contracts/src/benefits.ts` `addressLines` and `hoursSummary`; `apps/api/src/benefits/benefits-read.service.ts` fills both; `apps/guide/src/pages/benefits-pages.tsx` `BusinessPage` shows the lines, the map, and the grouped hours with the next change; delete the per-day `Hours` list (FR-017)
- [X] T053 [US3] `packages/guest-ui/src/frame.tsx`: «SOS» shown next to the emergency icon; update `brand.test.tsx` and `pages.test.tsx` (FR-018)
- [X] T054 [US3] Wording (R8):
  - guest.es.json: «Beneficios» (tab, title, home card, code label, QR label, back, `business_out`), «anfitrión» (`extras.paidDirect`), «correo» (`extras.byEmail`, `reopen.email`);
  - es.json: «compras con código de Beneficios», «anfitrión» and «correo» throughout;
  - English unchanged;
  - update the e2e specs that read the old words (`benefits-guide.spec.ts` «Guidesk Benefits» and the «Benefits» tab).
- [X] T055 [US3] `apps/guide/src/pages/benefits-pages.tsx` `PointsPage`: «Canjear puntos» gets `data-benefits-stay hidden` (FR-020)
- [X] T056 [US3] `packages/guest-ui/src/pages.tsx` `GuestSection`: a `local_recommendations` section ends with «Ver comercios con descuento ›» to «Beneficios» when `guide.benefits` exists (FR-021)

**Checkpoint**: package 9 done.

---

## Phase 8: User Story 4 - Public pages for visitors and businesses (Priority: P2, package 10, V2b-1)

**Goal**: landing plans and hero, the business sign-in, the host sign-in, the footer, legal pages.

**Independent Test**: spec US4.

### Tests for User Story 4

- [X] T057 [P] [US4] Unit tests in `apps/portal/test/sign-in-form.test.ts` (new): the button renders enabled with no error, the business «no access» line, the catalog's inline error and title, the footer's «Para comercios», `header="plain"` with `from=guide` links, and the legal layout's order. The inline error after a click (`aria-invalid`, `aria-describedby`, focus) is in `e2e/specs/a11y.spec.ts`, since the portal's unit tests render on the server
- [X] T058 [P] [US4] e2e `e2e/specs/public-pages.spec.ts` (update):
  - plan cards at 390 px with no sideways scroll;
  - the headline in the top quarter, and the mockup starting in the first screen;
  - «Para comercios» in the footer;
  - `/privacy?from=guide` with the plain header;
  - legal line length ≤ 68ch and the sticky table of contents at 1440.

  `provider-validate.spec.ts`: the side text and V2b-1's line. `a11y.spec.ts`: the sign-in title «Entrar · Guidesk», and «correo».

### Implementation for User Story 4

- [X] T059 [US4] `apps/portal/components/public/home-sections.tsx` and `apps/portal/app/globals.css`: `ul.plan-cards` below 48rem and the table from 48rem; delete the `.home-hero-text` `min-height` rule below 899 px and set the hero padding (FR-025)
- [X] T060 [US4] `apps/portal/app/[locale]/(auth)/layout.tsx` and `provider/sign-in/page.tsx`: the business side text `auth.providerTagline` (the business sign-in moves to its own route group `(provider-auth)` with the same URL; both layouts render `components/auth-shell.tsx`); `provider.signIn.noAccessYet` to V2b-1's sentence (es and en) (FR-022)
- [X] T061 [US4] `apps/portal/components/sign-in-form.tsx` and `apps/portal/app/[locale]/(auth)/sign-in/page.tsx`: the enabled button with an inline error on submit, «correo» in its strings, and `generateMetadata` «Entrar · Guidesk»; update `e2e/helpers/guest.ts` if the field label changes from «Tu email» (FR-023)
- [X] T062 [US4] `apps/portal/components/public/public-shell.tsx`: «Para comercios» in the footer, and `header="plain"`; `(public)/privacy/page.tsx` and `terms/page.tsx` read `from=guide`; the guide's privacy links add `?from=guide` (`apps/guide/src/handler.tsx:104`, the chat's `data-privacy-href`) (FR-024)
- [X] T063 [US4] `apps/portal/components/public/legal-document.tsx` and `globals.css`: `.legal` at 68ch, and from 64rem a grid with the sticky table of contents aside (FR-026); `pnpm bundle:check` runs in T070

**Checkpoint**: public pages done.

---

## Phase 9: User Story 5 - Accessibility details in the guide (Priority: P3, package 10)

**Goal**: the skip link, the language button state, scroll padding, sub-page titles, whole-card extras.

**Independent Test**: spec US5.

- [X] T064 [P] [US5] Unit tests in `packages/guest-ui/test/states.test.tsx` (the frame renders there with the same fixture guide): the skip link «Saltar al contenido», the language button's `aria-expanded="false"`, the sub-page title in the bar; `apps/guide/test/extras.test.tsx`: one link per extra card with the stretched-link class
- [X] T065 [US5] `packages/guest-ui/src/frame.tsx`: the skip link text (catalog `nav.skip`), the language button's `aria-expanded`, `Bar` `title` on sub-pages with a 44×44 back link; `apps/guide/src/client/guide.ts`: the popover `toggle` listener (FR-027, FR-029)
- [X] T066 [US5] `packages/guest-ui/styles/guide.css`: `html { scroll-padding-top }`; `apps/guide/src/pages/extras-pages.tsx` and CSS: the stretched card link (FR-028, FR-029). The card's one link to the extra covers it; inside a stay «Pedir», a shortcut to the request form (`#pedir`), sits above it
- [X] T067 [US5] e2e: in `guide-v2.spec.ts`, the first Tab shows «Saltar al contenido»; the language menu's state; a sub-page bar shows its title; in `extras-us2.spec.ts`, tapping an extra card away from its name opens it (the e2e extras have no photo)

---

## Phase 10: Polish

- [X] T068 Extend `e2e/specs/layout-sweep.spec.ts` to the guest guide (home, the «Llegada» page, «Beneficios», a business, extras, an extra, a block) and the public pages (landing, sign-in, the business sign-in, privacy) at 390, 1280 and 1440 px, with `expectWholeWords` on guide values (SC-007)
- [X] T069 Delete replaced code (plan §2.2):
  - `BenefitsHomeCard`, `MapPills`, `DistanceChips`;
  - the `.arrival` grid, the pills and distance chip CSS;
  - the guide's `Sheet` copy and `outOfStay()`;
  - unused catalog keys.

  `pnpm knip` stays green (the arrival helpers and `ICON_FILES` lose their unused exports; the unused `.sheet-lead` style goes; `.pills` stays for the empty stop's button).
- [X] T070 Fast gates; the changed-area unit tests; the guide build, `size:check` and `perf:lighthouse:guide`; the portal build and `bundle:check`; the e2e specs in quickstart.md in Linux Chromium
- [X] T071 Docs:
  - `docs/ux/design-system.md`: the «Llegada» block, the code card, map links, the distance slider, whole text;
  - the findings closed listed in the PR, with V2b-3's state;
  - status note and memory.

## Phase 11: After the merge (founder and audit, 2026-12-15)

- [X] T072 [US7] GH-3 as changed: `packages/guest-ui/src/components/map-links.tsx`, `packages/ui/src/brands/map-mark.tsx` and `guide.css` draw three equal buttons with logo and name; delete the tile styles and `ownTile`; the unit tests, `guide-v2.spec.ts` (320, 375 and 1440 px), the ADR-0011 amendment and the design system follow
- [X] T073 [US5] `guide.css` `.bar-row`, `.bar-back` and `.bar-lang`, and `frame.tsx`: a sub-page's bar fits from 320 px, with no overlap (FR-027); `layout-sweep.spec.ts` checks it at 320, 390 and 1440 px
- [X] T074 [US5] From 64rem a long title ends in an ellipsis before the destinations (`guide.css` `.bar-name`); `layout-sweep.spec.ts` checks it with a long extra's name at 1024 px (audit of #137, in #136)

## Dependencies

- Phase 2 (T003–T005) blocks US6, US7 and US1.
- US6 before US7: `MapLinks` goes into US6's «Cómo llegar» sheet.
- T025 waited for the founder's files (in on 2026-12-15). Everything else in US7 proceeded, with
  names as text until then.
- US1, US2, US3, US4 and US5 are independent of each other after Phase 2, except:
  - T041/T042 (`[data-ask]`) before T067;
  - T054 (wording) before the e2e that read words (T032, T049).
- US4 is portal-only and can run beside the guide stories.

## Parallel Example

```text
After Phase 2: T006, T007, T008, T009 (US6 tests) in parallel; then T010–T019 in order (shared files).
US4 (T057–T063, portal) can run beside any guide story.
```

## Implementation Strategy

1. **MVP**: Phase 2, then US6 and US7, the founder's decisions. Stop and check the home at 390 and
   1440 px.
2. **Then**: US1, then US2, then US3, US4 and US5, with the size gate after each.
3. **Finish**: Polish, then one PR for 036b. If the diff grows past what one audit pass can
   review, split as 036b-1 (US6, US7, US1) and 036b-2 (US2 to US5), and tell the coordinator first.
