---

description: "Task list for spec 028 Benefits code and points"
---

# Tasks: Benefits code and points

**Input**: Design documents from `/specs/028-benefits-code/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md), [quickstart.md](quickstart.md)

**Tests**: Constitution V and the plan ask for tests first. Each story lists its tests before its
code; they fail until the story's code lands. No eval input changes, so the eval jobs run on the
fake model.

**Organization**: Phase 2 holds the schema, migrations, contracts and domain helpers every story
needs. US1 (codes) and US7 (the pin gives the zone) are both P1; US7's rules are what make a
property qualify, so they come right after US1. Each story leaves `pnpm lint`, `pnpm typecheck` and
`pnpm test` green and is committed on its own.

**Radius rework** (founder, 2026-12-09, after the first review of gSoto23/guide#76): the first build
gave zones from distritos and required the distrito in Costa Rica. Before merge it was replaced by
zones as circles, the required pin and the guest radius (research R1, R2, R16). The tasks below
describe the build as it is now; Phase 11 lists the rework's own steps.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US7)
- Paths are from the repository root; `guest i18n` = `packages/i18n/messages/guest.{es,en}.json`;
  `portal i18n` = `packages/i18n/messages/{es,en}.json`

---

## Phase 1: Setup

- [X] T001 Rebase `028-benefits-code` on `main` after gSoto23/guide#75 merges, so migration `0048` is in place and this spec's migrations are `0049` and `0050` *(Done: the branch contains `main` at 54921f7, after gSoto23/guide#75.)*
- [X] T002 Record La Fortuna's circle in spec.md Assumptions and data-model.md: prefix `LF`, center 10.47089, −84.64535 (the central park by the church), radius 10 km *(Replaces the distrito list, which the radius model made moot.)*

---

## Phase 2: Foundational (blocking)

### Tests first

- [X] T003 [P] Unit tests for `packages/domain/src/benefits/code.ts` in `packages/domain/test/benefits/code.test.ts`: the alphabet is exactly `23456789ABCDEFGHJKMNPQRSTVWXYZ`; `parseBenefitCode` accepts `lf-7k3q-m9xa`, `LF 7K3Q M9XA`, `lf7k3qm9xa` → `LF-7K3Q-M9XA`; refuses wrong length, `O`/`0`/`1`/`I`/`L`/`U`, and an unknown prefix before any lookup; `formatBenefitCodeForSpeech` spaces each character
- [X] T004 [P] Unit tests for `validity.ts` in `packages/domain/test/benefits/validity.test.ts`: from 00:00 on check-in day to 23:59:59.999 on checkout day in `America/Costa_Rica`; extension to checkout + 30 counts, beyond is clamped; a checkout moved earlier clamps the extension; revoked is never valid; states upcoming/active/expired/revoked at the edges; `maxExtensionDate`
- [X] T005 [P] Unit tests for `property-link.ts` in `packages/domain/test/benefits/property-link.test.ts`: changeover day shows the departing stay until its checkout time (stay time, else property time, else 23:59), then the arriving one; a two-day overlap shows the one that started first until it ends; future and past stays never show; extensions do not keep a stay on the property link
- [X] T006 [P] Unit tests for `points.ts`, `distance.ts`, `hours.ts` in `packages/domain/test/benefits/`: `pointsForPurchase(999)=0`, `(1000)=1`, `(12500)=12`, refuses negatives and fractions; haversine within 0.5 % of known distances; `formatDistance(800,'es')='800 m'`, `(2430,'es')='2,4 km'`, `(2430,'en')='2.4 km'`; `nextBenefitsRadius` and `boundingBox` (never smaller than the circle); `isOpenNow` for two ranges, a range past midnight, no hours → null

### Schema, migrations, domain, contracts

- [X] T007 Add `packages/db/src/schema/benefits.ts` (`benefitCode` with a nullable `zone_id`, `pointsEntry`, `missingPurchaseReport` with the columns, checks and indexes of data-model.md) and change `packages/db/src/schema/network.ts`: `zone.codePrefix` (`^[A-Z]{2,3}$`, not an ISO 3166-1 code, unique), `centerLatitude`, `centerLongitude`, `radiusKm` (above 0, at most 200), `business.zoneId` nullable with ON DELETE SET NULL, `business.country` (`^[A-Z]{2}$`, default `CR`), `business_country_location_idx`, `business_zone_status_idx` dropped; `property.zoneId` with `property_zone_idx` in `properties.ts`; export from `packages/db/src/schema/index.ts`
- [X] T008 Generate migration `0049_benefits` with drizzle-kit (temporary config without the Finder copies); add the zone columns as nullable, set La Fortuna's prefix, center and radius, then `NOT NULL`
- [X] T009 Write custom migration `0050_benefits_rls.sql`: RLS enabled and forced with `_system`, member-read, owner/admin update and staff-read policies (data-model.md); grants (`SELECT`, `UPDATE (extended_until)` on `benefit_code` only); functions `geo_distance_m`, `zone_for_point`, `benefit_code_draw`, `benefit_code_target`, `benefit_code_ensure`, `benefit_code_revoke` (`SECURITY DEFINER` where they write, `search_path = pg_catalog, public`); triggers `property_located_zone`, `business_located_zone`, `zone_circle_changed`, `stay_benefit_code`, `property_benefit_codes`, `benefit_code_guard`, `points_entry_balance`, `points_entry_append_only`; `zone_member_read`; backfill zones from pins, then `SELECT benefit_code_ensure(id) FROM stay WHERE status = 'active'`
- [X] T010 [P] Implement `packages/domain/src/benefits/` (`code.ts`, `validity.ts`, `property-link.ts`, `points.ts`, `distance.ts`, `hours.ts`, `limits.ts`, `index.ts`) and export it from `packages/domain/src/index.ts`; T003–T006 pass
- [X] T011 [P] Add `packages/contracts/src/benefits.ts` (`QrData`, `CodeState`, the guest list, business, `me`, missing-purchase request, host `benefitCode`, property benefits) and change `guest.ts` (`GuestGuide.benefits`), `stays.ts` (`StayOverview.benefitCode`), `properties.ts` and `house.ts` (the pin required on create and house data, in every country), `admin.ts` (`zoneId` removed; zones with `codePrefix`, `center` and `radiusKm`); the guest list query (`scope`, `category`, `page`)
- [X] T012 [P] Add the guest `benefits` namespace (distance chips, «Todo el país», empty messages) to guest i18n and the `benefits`, `properties.facts.pinRequired`, `properties.house.pinRequired`, the import's `pin_required` reason and `admin.businesses.zone` keys to portal i18n (es, en)

**Checkpoint**: migrations apply on a fresh database and on one at `0048`; `lint:rls` passes.

---

## Phase 3: User Story 1 - Every stay gets one Benefits code (P1)

**Goal**: every qualifying stay has exactly one code, created and revoked in the database.

**Independent Test**: create, import, move, cancel and reactivate stays and read their codes.

### Tests first

- [X] T013 [P] [US1] DB integration tests in `packages/db/test/integration/benefit-code.test.ts`: a stay in La Fortuna gets one `LF-XXXX-XXXX`; outside every zone the country code (`CR-`, `PA-`); no code without a pin, for `may_be_block` or a duplicate; clearing `may_be_block` creates it; cancel and hide revoke; reactivation draws a new code; a moved checkout keeps the same code; a past checkout gets none; a property that gets its pin gets codes for current and future stays only; a pin that leaves the zone revokes nothing and keeps the prefix; overlapping circles give the nearest center and a changed circle recomputes; a directly written `zone_id` is ignored; the guard refuses edits to `code`, `stay_id`, a second `revoked_at`, and `extended_until` outside checkout + 1 … + 30
- [X] T014 [P] [US1] DB integration test `packages/db/test/integration/benefit-code-draw.test.ts`: 100,000 `benefit_code_draw('LF')` values match the format, use all 30 symbols, pass a chi-square test per position (critical 66.15 for 29 degrees of freedom at p = 0.0001), and parse with the domain `parseBenefitCode`; a forced collision retries (SC-002)
- [X] T015 [P] [US1] Worker integration tests in `apps/worker/test/integration/calendar-refresh.test.ts` and `csv.test.ts`: a refresh that adds, moves, cancels and reactivates stays leaves each with the right code state; the spreadsheet import's new stays get codes
- [X] T016 [P] [US1] API integration test in `apps/api/test/integration/benefit-code-stays.test.ts`: manual create, feed add and cancel through the endpoints produce and revoke codes inside the request transaction, as `guidesk_app` *(Built as `apps/api/test/integration/stay-benefit-code.test.ts`; feed adds and cancels run in the worker tests, T015.)*

### Implementation

- [X] T017 [US1] Make T013–T016 pass with `0050` (fix functions and triggers, not the tests); time a 200-stay refresh against `main` and note it in quickstart.md *(Timing in quickstart.md, «Local run»: about 12 ms more per 200 new stays, branch against itself.)*
- [X] T018 [US1] Demo seed: give each demo property its pin in `apps/api/src/demo/seed.ts`; test in `apps/api/test/integration/demo-seed.test.ts` that demo stays get `CR-` codes (outside every zone) and seeding still passes

**Checkpoint**: codes exist for every qualifying stay through every write path.

---

## Phase 4: User Story 7 - Every house has a pin, and the pin gives the zone (P1)

**Goal**: one rule for houses and businesses; the pin required for new houses in every country.

**Independent Test**: create and edit properties and businesses inside, outside and between zones, in and outside Costa Rica; import a spreadsheet.

### Tests first

- [X] T019 [P] [US7] API integration tests in `apps/api/test/integration/property-pin.test.ts`: create and house-data PUT without a pin → `422` with `fields.pin`, in Costa Rica and elsewhere; a Costa Rica house without a distrito is saved with the zone of its pin; moving the pin moves the zone; a house saved before this spec without a pin still reads, saves its other data only with a pin, and its guide still serves
- [X] T020 [P] [US7] Domain test in `packages/domain/test/properties/csv.test.ts`: a row without a map link or with an unreadable one is an error (`pin_required`, `link_not_understood`); an unknown distrito stays a warning
- [X] T021 [P] [US7] Admin integration tests in `apps/api/test/integration/admin-businesses.test.ts`: the business body refuses `zoneId` (strict); detail and list show the zone the pin gives or `null`; `GET admin/zones` returns `codePrefix`, `center` and `radiusKm`; the list's zone filter reads the stored zone
- [X] T022 [P] [US7] API integration test for `GET properties/:id/benefits`: `zone`, `needsPin`, `needsCountry`, `today` for each case; another workspace → 404 *(Built in `stay-benefit-code.test.ts`, «Property Benefits card» cases.)*

### Implementation

- [X] T023 [US7] API: the pin required through the contracts in the property create path and `apps/api/src/house/house.service.ts`; the import and the listing flow send it; `GET properties/:propertyId/benefits` with any-member access *(The route lives in `apps/api/src/benefits/benefits-host.controller.ts`; see plan.md, Deviations.)*
- [X] T024 [US7] Spreadsheet import: change `packages/domain/src/properties/csv.ts` (row errors, error-file messages es/en) and its template comment («Obligatorios: el nombre y la ubicación»)
- [X] T025 [US7] Admin: `apps/api/src/admin/businesses.service.ts` reads the stored zone (list, detail, filter, souvenir shop list), drops `zoneId` and `unknown_zone`; `zones` returns prefix, center and radius
- [X] T026 [US7] Portal: the map picker required (asterisk, own message, focus) in `components/properties/house-data-form.tsx`, `core-facts-form.tsx` and the listing flow (`new/listing` gains the picker and joins the picker routes in `lib/csp.ts`); `PropertyBenefitsCard` («Marca la ubicación de la casa», zone or «Sin zona», «Estadía de hoy») on `app/[locale]/(app)/properties/[propertyId]/page.tsx`; `components/admin/business-form.tsx` drops the zone select and shows the pin's zone (`zoneOfPin`) or «Sin zona»
- [X] T027 [US7] e2e: `e2e/helpers/staff.ts` `createBusiness` sends a La Fortuna pin and no `zoneId`; `e2e/specs/admin-businesses.spec.ts` shows «Zona: Sin zona» before the pin and «Zona: La Fortuna» after; `e2e/specs/benefits-host.spec.ts` checks «Marca la ubicación de la casa» for a house without a pin; `placePin` in `e2e/helpers/address.ts` for every spec that creates a house through the form

**Checkpoint**: pin and zone rules hold in the API, import, portal and admin.

---

## Phase 5: User Story 2 - The guest sees Benefits and their code (P1)

**Goal**: the Benefits tab, home card and G4 page, server-rendered and upgraded on the stay link.

**Independent Test**: property link and stay link, during and outside a stay, with and without businesses.

### Tests first

- [X] T028 [P] [US2] API integration tests in `apps/api/test/integration/guest-benefits.test.ts`: `GuestGuide.benefits` null without a pin, without businesses in the country, with only `out` businesses or without a current offer; the list shows the country's in-network businesses with offers in `lang` within the chosen distance (10 km by default, 25, 50, 100, the whole country), grouped by category nearest first, capped at 6 a category under «Todos» with each category's total and at 24 a page in one category, with `nextRadius`; a strict query (`422` otherwise); first photo URL on the guest network media route; ≤ 6 queries with 50 businesses; `propertyLinkCode` follows research R9; `benefits/me` returns the session stay's code (including expired), 401 without cookie, 403 for a session of another guide; responses on the property link never contain access codes, points or reports (AC-SEC-001); the QR path matches `^[MhvVHz0-9 ]+$` and decodes to `{PANEL_ORIGIN}/v/{code}`
- [X] T029 [P] [US2] Guide unit tests in `apps/guide/test/benefits-pages.test.tsx`: tab bar order and conditions; home card states; G4 sections in order; distance chips as links with `?r=` that keep the category, category chips with `?c=` that keep the distance; «Ver los N de …» and «Ver más»; the empty message with the next distance and «Todo el país»; the code card states (active, upcoming, expired, none); the QR drawn only from a valid path; the code has an accessible name read character by character (FR-020); `/benefits` with `benefits: null` redirects home; `/explore` redirects to `/benefits`
- [X] T030 [P] [US2] Guide client test in `apps/guide/test/client-benefits.test.ts`: the session upgrade replaces the code card and fills points; the offline copy is stored and shown when the fetch fails; no access code is ever written to storage; the remembered distance (`rememberedRadius`) *(The guide tests have no DOM, so the session upgrade is covered end to end in `benefits-guide.spec.ts`; the unit test covers the offline copy, the QR check and the spelling.)*
- [X] T031 [P] [US2] e2e `e2e/specs/benefits-guide.spec.ts`: a house with two near businesses and one 30 km away; property link and stay link during a stay; outside a stay; the far business only from 50 km, through the empty message's link, and the distance kept for the session; chips without script; a country without businesses hides the tab; axe at 375 and 1280 px *(Each Benefits spec uses its own country and zone; see plan.md, Deviations.)*

### Implementation

- [X] T032 [US2] API: `apps/api/src/benefits/benefits-read.service.ts` (the house's pin and country, in-network businesses with current offers through a bounding box and the exact distance, ranked per category, first photos, code states), `qr.service.ts` (`QRCode.create` → `{ size, path }`), `apps/api/src/guest/benefits.controller.ts` (guide benefits list, network media, `me`), `guest-guide.service.ts` gains `benefits`; register in the guest module *(The current offer comes from a `LATERAL` join; see plan.md, Deviations.)*
- [X] T033 [US2] Guide: routes in `apps/guide/src/handler.tsx` (3–6 parts under `benefits`, Explore entry redirects to Benefits), `apps/guide/src/api-client.ts` calls, `components/benefits.tsx` (`BenefitsCode`, `QrImage`, `HowItWorksSteps`, `DistanceChips`, `CategoryChips`, `BusinessCard`, `benefitsHref`), `pages/benefits-pages.tsx` (G4), the Benefits tab in `components/layout.tsx` and card in `pages/guide-pages.tsx`; styles in the guide stylesheet with 023 tokens (C1, C2, C11, C12)
- [X] T034 [US2] Guide client: `apps/guide/src/client/benefits.ts` (session upgrade, offline copy in `localStorage`, QR built with `createElementNS`, the distance kept in `sessionStorage` per guide link), loaded from `client/guide.ts`; `sw-rules.ts` unchanged except a test that Benefits pages are stored as pages
- [X] T035 [US2] Size check: add the Benefits page to `apps/guide/scripts/check-size.ts`; keep `guide.js` ≤ 15 KB gzip

**Checkpoint**: guests see Benefits and their code; budgets green.

---

## Phase 6: User Story 3 - The guest opens a business and shows the code (P2)

### Tests first

- [X] T036 [P] [US3] API integration tests in `apps/api/test/integration/guest-benefits-business.test.ts`: detail fields; open-now from hours and the property time zone; souvenir shops list only active souvenirs; out, another country, no offer, not started, no pin → 404 *(Built in `guest-benefits.test.ts`, business detail cases.)*
- [X] T037 [P] [US3] Guide unit tests in `apps/guide/test/benefits-business.test.tsx`: G5 sections and both variants; «Mostrar mi código» as a dialog trigger with a page link fallback; the code page (`/benefits/{id}/code`); no map without a pin or key; Instagram and TikTok as text pills *(Built in `benefits-pages.test.tsx`.)*
- [X] T038 [P] [US3] e2e additions to `e2e/specs/benefits-guide.spec.ts`: open a food business and a souvenir shop, show the code (dialog with focus in and back; page without script), axe on both variants and the dialog

### Implementation

- [X] T039 [US3] API: business detail in `benefits-read.service.ts` and `benefits.controller.ts`
- [X] T040 [US3] Guide: G5 and the code page in `pages/benefits-pages.tsx`, `OfferCallout`, `SouvenirGrid`, open-now label, `MapView` reuse from spec 026, directions links; the code dialog in `client/benefits.ts`

---

## Phase 7: User Story 6 - The host sees and extends a stay's code (P2)

### Tests first

- [X] T041 [P] [US6] API integration tests in `apps/api/test/integration/stay-benefit-code.test.ts`: `StayOverview.benefitCode` for code, no pin, no country, block, past stay; owner and admin extend to checkout + 30 and remove; + 31 and before checkout → 422; agent → 403; other workspace → 404; RLS refuses a direct update of `code` by `guidesk_app`
- [X] T042 [P] [US6] Portal unit tests in `apps/portal/test/benefit-code-block.test.tsx`: code, «Vale hasta», «Extender» only with `canExtend`, date limits, the missing-pin notice with its link *(Built as `apps/portal/test/benefit-code-block.test.ts` with React's server renderer, plus `benefits.test.ts` for the date limits.)*
- [X] T043 [P] [US6] e2e `e2e/specs/benefits-host.spec.ts`: owner extends and the guide shows the new date; agent sees no «Extender»; property page «Estadía de hoy»; axe

### Implementation

- [X] T044 [US6] API: `benefitCode` in the stay overview (`apps/api/src/calendar/` overview) and `PUT stays/:stayId/benefit-code` in `apps/api/src/stays/` under `properties.manage`
- [X] T045 [US6] Portal: `components/calendar/benefit-code-block.tsx` and `extend-code-control.tsx` in `StayView`

---

## Phase 8: User Story 4 - The guest checks their points (P2)

### Tests first

- [X] T046 [P] [US4] DB integration tests in `packages/db/test/integration/points-entry.test.ts`: the balance is the sum; an entry that would go below zero is refused (`points_balance_negative`), also under two concurrent inserts; sign rules per source; updates and deletes refused; the code's deletion cascades
- [X] T047 [P] [US4] API integration additions to `guest-benefits.test.ts`: `benefits/me` points balance and entries newest first; property link gets no points
- [X] T048 [P] [US4] Guide unit tests in `apps/guide/test/benefits-points.test.tsx`: Mis puntos and Canjear puntos on the stay link (shortfall «Te faltan 30»), the property-link notice *(Built in `benefits-pages.test.tsx`.)*
- [X] T049 [P] [US4] e2e `e2e/specs/benefits-points.spec.ts`: entries inserted through `e2e/helpers/db.ts`, balance and list, redeem page, property-link notice; axe

### Implementation

- [X] T050 [US4] API: points in `benefits/me`
- [X] T051 [US4] Guide: G6 pages, `PointsBalance`, `PurchaseRow`, `SouvenirRow`; client fills them from `me`

---

## Phase 9: User Story 5 - The guest reports a missing purchase (P3)

### Tests first

- [X] T052 [P] [US5] API integration tests in `apps/api/test/integration/guest-missing-purchase.test.ts`: a valid report is stored pending; each field error; expired code → 409; sixth of the day → 429 `rate_limited`; twenty-first → 429 `report_limit`; property link → 403; cross-stay IDs ignored (AC-SEC-003, AC-SEC-005)
- [X] T053 [P] [US5] Guide client test additions in `client-benefits.test.ts` and e2e in `benefits-points.spec.ts`: the sheet opens, validates, says «Lo revisamos», closes with focus back; axe on the sheet *(The sheet is DOM behaviour, so it is covered in `benefits-points.spec.ts` rather than the DOM-less unit test.)*

### Implementation

- [X] T054 [US5] API: `apps/api/src/benefits/missing-reports.service.ts` and the POST route with the rate limit and count
- [X] T055 [US5] Guide: the missing-purchase sheet (`ActionSheetForm` variant) in `client/benefits.ts` and its markup in `pages/benefits-pages.tsx`

---

## Phase 10: Polish and cross-cutting

- [X] T056 [P] Authorization matrix test over every endpoint in contracts/api.md (`apps/api/test/integration/benefits-access.test.ts`, SC-007)
- [X] T057 [P] Docs: `docs/architecture/security.md` data classes and the SEC-22 note; `docs/product` pages that name Explore or the zone field, if any
- [X] T058 [P] Lighthouse CI: add `/benefits` of the fixture guide to the guide's Lighthouse targets
- [X] T059 Remove what this spec replaces and run knip: `zoneId` in the business contract, the zone select, `unknown_zone`, `business_zone_status_idx`, the Explore removed-route entry, the guide's zone line, the import's map-link warning *(knip clean; the Explore entry now redirects with `to`.)*
- [X] T060 Gates: `pnpm format:check` (whole repo), lint, typecheck, `pnpm test`, knip, db/api/worker integration, `lint:rls`, every e2e spec this spec touches, `size:check`, `bundle:check` *(All pass; one API integration flake that predates this spec is recorded in quickstart.md.)*
- [X] T061 quickstart.md local run recorded *(After the rework and the auditor's fixes: see T067.)*
- [X] T070 Fixes from the auditor's review of `ec8e57c`: the report's daily limit runs before the locked transaction (O-03, PERF §4), and a non-Costa Rica spreadsheet row with a distrito warns `district_not_used` (domain test)
- [X] T069 After merge: the staging check with «Prueba» data per quickstart.md, recorded in quickstart.md in the closeout PR (2026-12-09: deploy, migrations, picker headers, the pin notice and the hidden Benefits tab; the «Prueba» business steps wait for a passkey on the founder's account in the implementer's browser, as 027's staff steps do; step 2 run the same day with «Casa Prueba La Fortuna», a labeled test house left on staging)

## Follow-ups (next small PR)

- The `locked-fields` integration test can match `4821` inside a random ID (rare false failure).
- `admin-businesses` e2e failed once at «Cambiar oferta» (expected 5,5 %, got 5 %); it passed on
  rerun and 028 does not touch the offer editor.
- The sandbox audio test times out under the parallel unit run; it passes alone.
- The founder's existing «Demo · Guidesk» houses on staging have no pin, so Benefits is hidden
  there. The founder can mark each location in «Editar datos de la casa», or a fresh demo seed
  covers it: the seed sets pins (near Santa Teresa and Escazú, outside the La Fortuna zone), so
  Benefits shows once Costa Rica has an active business. Staging data is not changed here.
- `benefits/me` builds the nearest-100 sheet from the whole country on every call (16 ms at 3,000
  businesses, the auditor's NIT 1): a 100 km box first when the network grows.

## Dependencies

- Phase 2 blocks everything. US1 needs `0050`; US7 needs US1's triggers to show codes appearing when a house gets its pin.
- US2 needs US1 and US7; US3 needs US2's read service; US4 and US5 need US2's `me` endpoint; US6 needs US1.
- Polish last.

## Parallel examples

- Phase 2: T003–T006 together, then T010, T011 and T012 together.
- US1: T013, T014, T015 and T016 together.
- US7: T019–T022 together; T024 beside T023.
- Rework: T063–T066 together after T062.

## Implementation strategy

MVP is US1 + US7 + US2: codes exist and guests see Benefits with their code. US3, US6, US4 and US5
follow in that order; each is committed on its own with its tests.

---

## Phase 11: Radius rework (founder, 2026-12-09)

- [X] T062 Rewrite the unmerged `0049` and `0050` for zones as circles: drop the `zone_district` table, the distrito index and the distrito trigger; add the zone circle, `property.zone_id`, `business.country`, the location triggers and the country prefix (research R1, R16)
- [X] T063 [P] API and worker: the guest list by distance and country (`scope`, `category`, `page`), the stored zone in admin reads, `no_pin` and `no_country` reasons, the demo seed's pins; integration tests updated per file country (PA, GT, DO, BZ, NI, SV, HN) so suites sharing a database never mix lists
- [X] T064 [P] Guide: distance chips, grouped lists, «Ver los N de …», «Ver más», the empty message, «Descuentos en comercios cerca de la casa», the remembered distance; the fixture guide filters by distance
- [X] T065 [P] Portal and texts: the required map picker in three forms, the listing flow's picker and CSP route, the host card's pin and country notices, the admin zone line; the distrito optional again (its required error and import errors removed)
- [X] T066 [P] e2e: Benefits specs on their own countries and zones (`readyPlace` retires earlier runs' businesses), pins in every API create body and every form-created house (`placePin`), the CSV rows' coordinates
- [X] T068 Fixes from the auditor's review of `8b4e892`: the `benefit_code (stay_id, created_at DESC)` index in `0049` (D-02); the host card's reads in the RLS transaction (T-02); `rel="noopener noreferrer"` on the guide's outbound links (B-05); the portal code spelled for screen readers (FR-020); per-field errors in the report form (WCAG 3.3.1); the report form inert on the property link (AC-SEC-001); the expired offline copy forgotten; the report limit counted under a row lock (AC-SEC-005); points dates and the report date in the house's time zone; colones on Mis puntos rows; «‹ Mis puntos» on Canjear puntos; the extend form's focus; axe at 375 and 1280 px (SC-006); the NITs (the code pattern test, `Fetched` unexported, the view query kept on the language redirect, focus on the sent message, the domain's `addDays`, «Sin código» out of the code span, the card's load error, the zone line's text, `unknown_zone` removed, an explicit `country: null` checked), and the listing route in the Permissions-Policy picker list
- [X] T067 Gates again after the rework (T060's list) and the quickstart's local run table updated

