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
needs. US1 (codes) and US7 (zones from distritos) are both P1; US7's rules are what make a property
qualify, so they come right after US1. Each story leaves `pnpm lint`, `pnpm typecheck` and `pnpm
test` green and is committed on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US7)
- Paths are from the repository root; `guest i18n` = `packages/i18n/messages/guest.{es,en}.json`;
  `portal i18n` = `packages/i18n/messages/{es,en}.json`

---

## Phase 1: Setup

- [X] T001 Rebase `028-benefits-code` on `main` after gSoto23/guide#75 merges, so migration `0048` is in place and this spec's migrations are `0049` and `0050` *(Done: the branch contains `main` at 54921f7, after gSoto23/guide#75.)*
- [ ] T002 Record the founder's answer on La Fortuna's distritos in spec.md Assumptions and data-model.md `zone_district` seed (proposal: `21007`, `21008`, `20213`) *(Open: waiting on the founder's list through the coordinator; the seed has `21007`, and adding distritos later is a data change.)*

---

## Phase 2: Foundational (blocking)

### Tests first

- [X] T003 [P] Unit tests for `packages/domain/src/benefits/code.ts` in `packages/domain/test/benefits/code.test.ts`: the alphabet is exactly `23456789ABCDEFGHJKMNPQRSTVWXYZ`; `parseBenefitCode` accepts `lf-7k3q-m9xa`, `LF 7K3Q M9XA`, `lf7k3qm9xa` → `LF-7K3Q-M9XA`; refuses wrong length, `O`/`0`/`1`/`I`/`L`/`U`, and an unknown prefix before any lookup; `formatBenefitCodeForSpeech` spaces each character
- [X] T004 [P] Unit tests for `validity.ts` in `packages/domain/test/benefits/validity.test.ts`: from 00:00 on check-in day to 23:59:59.999 on checkout day in `America/Costa_Rica`; extension to checkout + 30 counts, beyond is clamped; a checkout moved earlier clamps the extension; revoked is never valid; states upcoming/active/expired/revoked at the edges; `maxExtensionDate`
- [X] T005 [P] Unit tests for `property-link.ts` in `packages/domain/test/benefits/property-link.test.ts`: changeover day shows the departing stay until its checkout time (stay time, else property time, else 23:59), then the arriving one; a two-day overlap shows the one that started first until it ends; future and past stays never show; extensions do not keep a stay on the property link
- [X] T006 [P] Unit tests for `points.ts`, `distance.ts`, `hours.ts` in `packages/domain/test/benefits/`: `pointsForPurchase(999)=0`, `(1000)=1`, `(12500)=12`, refuses negatives and fractions; haversine within 0.5 % of known distances; `formatDistance(800,'es')='800 m'`, `(2430,'es')='2,4 km'`, `(2430,'en')='2.4 km'`; `isOpenNow` for two ranges, a range past midnight, no hours → null

### Schema, migrations, domain, contracts

- [X] T007 Add `packages/db/src/schema/benefits.ts` (`benefitCode`, `pointsEntry`, `missingPurchaseReport` with the columns, checks and indexes of data-model.md) and change `packages/db/src/schema/network.ts`: `zone.codePrefix` (`^[A-Z]{2,3}$`, unique), new `zoneDistrict` (`district_code char(5)` PK `^[0-9]{5}$`, `zone_id` FK cascade), drop `business.zoneId` and `business_zone_status_idx`, add `business_district_status_idx`; export from `packages/db/src/schema/index.ts`; `property_district_idx` in `properties.ts`
- [X] T008 Generate migration `0049_benefits` with drizzle-kit (temporary config without the Finder copies); add `zone.code_prefix` as nullable there and set `LF` then `NOT NULL` in `0050`
- [X] T009 Write custom migration `0050_benefits_rls.sql`: RLS enabled and forced with `_system`, member-read, owner/admin update and staff-read policies (data-model.md); grants (`SELECT`, `UPDATE (extended_until)` on `benefit_code` only); functions `benefit_code_draw`, `benefit_code_qualifies`, `benefit_code_ensure`, `benefit_code_revoke` (`SECURITY DEFINER`, `search_path = pg_catalog, public`); triggers `stay_benefit_code`, `property_benefit_codes`, `zone_district_benefit_codes`, `benefit_code_guard`, `points_entry_balance`, `points_entry_append_only`; seed `LF` and the approved distritos; backfill `SELECT benefit_code_ensure(id) FROM stay WHERE status = 'active'`
- [X] T010 [P] Implement `packages/domain/src/benefits/` (`code.ts`, `validity.ts`, `property-link.ts`, `points.ts`, `distance.ts`, `hours.ts`, `limits.ts`, `index.ts`) and export it from `packages/domain/src/index.ts`; T003–T006 pass
- [X] T011 [P] Add `packages/contracts/src/benefits.ts` (`QrData`, `CodeState`, the guest list, business, `me`, missing-purchase request, host `benefitCode`, property benefits) and change `guest.ts` (`GuestGuide.benefits`), `stays.ts` (`StayOverview.benefitCode`), `properties.ts` (Costa Rica needs a distrito in create and house data: `district_required`), `admin.ts` (`zoneId` removed; zones with `codePrefix` and `districts`)
- [X] T012 [P] Add the guest `benefits` namespace to guest i18n and the `benefits`, `stays.code`, `properties.benefits`, `address.districtRequired` and `admin.businesses.zone` keys to portal i18n (es, en)

**Checkpoint**: migrations apply on a fresh database and on one at `0048`; `lint:rls` passes.

---

## Phase 3: User Story 1 - Every stay gets one Benefits code (P1)

**Goal**: every qualifying stay has exactly one code, created and revoked in the database.

**Independent Test**: create, import, move, cancel and reactivate stays and read their codes.

### Tests first

- [X] T013 [P] [US1] DB integration tests in `packages/db/test/integration/benefit-code.test.ts`: a manual insert in a mapped distrito gets one `LF-XXXX-XXXX`; no code without a distrito, outside a zone, outside Costa Rica, for `may_be_block` or a duplicate; clearing `may_be_block` creates it; cancel and hide revoke; reactivation draws a new code; a moved checkout keeps the same code; a past checkout gets none; a `zone_district` insert and a property `district_code` update create codes for current and future stays only; a zone change revokes nothing; the guard refuses edits to `code`, `stay_id`, a second `revoked_at`, and `extended_until` outside checkout + 1 … + 30
- [X] T014 [P] [US1] DB integration test `packages/db/test/integration/benefit-code-draw.test.ts`: 100,000 `benefit_code_draw('LF')` values match the format, use all 30 symbols, pass a chi-square test per position (critical 66.15 for 29 degrees of freedom at p = 0.0001), and parse with the domain `parseBenefitCode`; a forced collision retries (SC-002)
- [X] T015 [P] [US1] Worker integration tests in `apps/worker/test/integration/calendar-refresh.test.ts` and `csv.test.ts`: a refresh that adds, moves, cancels and reactivates stays leaves each with the right code state; the spreadsheet import's new stays get codes
- [X] T016 [P] [US1] API integration test in `apps/api/test/integration/benefit-code-stays.test.ts`: manual create, feed add and cancel through the endpoints produce and revoke codes inside the request transaction, as `guidesk_app` *(Built as `apps/api/test/integration/stay-benefit-code.test.ts`; feed adds and cancels run in the worker tests, T015.)*

### Implementation

- [X] T017 [US1] Make T013–T016 pass with `0050` (fix functions and triggers, not the tests); time a 200-stay refresh against `main` and note it in quickstart.md *(Timing in quickstart.md, «Local run»: about 12 ms more per 200 new stays, branch against itself.)*
- [X] T018 [US1] Demo seed: set each demo property's `districtCode` to its distrito (`60111`, `10201`) in `apps/api/src/demo/seed.ts`; test in `apps/api/test/integration/demo-seed.test.ts` that demo stays get no code (no zone) and seeding still passes

**Checkpoint**: codes exist for every qualifying stay through every write path.

---

## Phase 4: User Story 7 - The zone comes from the distrito (P1)

**Goal**: one rule for houses and businesses; the distrito required for Costa Rica addresses.

**Independent Test**: create and edit properties and businesses in mapped, unmapped and non-Costa Rica places; import a spreadsheet.

### Tests first

- [X] T019 [P] [US7] API integration tests in `apps/api/test/integration/property-district.test.ts`: create and house-data PUT with `country: "CR"` and no distrito → `422 district_required`; non-Costa Rica without distrito → saved; an existing Costa Rica property without a distrito still reads and its guide still serves
- [X] T020 [P] [US7] Domain test in `packages/domain/test/properties/csv.test.ts`: a Costa Rica row with no distrito or an unknown one is an error (`district_required`, `unknown_district`), not a warning; a non-Costa Rica row needs none
- [X] T021 [P] [US7] Admin integration tests in `apps/api/test/integration/admin-businesses.test.ts` and `admin-zones.test.ts`: the business body refuses `zoneId` (strict); detail and list show the zone from the distrito or `null`; `GET admin/zones` returns `codePrefix` and `districts`; the list's zone filter follows the join *(Both in `admin-businesses.test.ts`: «derives the zone from the distrito» and «lists zones with their prefix and distritos».)*
- [X] T022 [P] [US7] API integration test in `apps/api/test/integration/property-benefits.test.ts`: `GET properties/:id/benefits` gives `zone`, `needsDistrict`, `outsideCostaRica`, `today` for each case; another workspace → 404 *(Built in `stay-benefit-code.test.ts`, «Property Benefits card» cases.)*

### Implementation

- [X] T023 [US7] API: Costa Rica distrito rule in the property create path and `apps/api/src/house/house.service.ts` (via the contracts); `GET properties/:propertyId/benefits` in a new `apps/api/src/properties/property-benefits.controller.ts` with any-member access *(The route lives in `apps/api/src/benefits/benefits-host.controller.ts`; see plan.md, Deviations.)*
- [X] T024 [US7] Spreadsheet import: change `packages/domain/src/properties/csv.ts` (row errors, error-file messages es/en) and its template comment
- [X] T025 [US7] Admin: `apps/api/src/admin/businesses.service.ts` derives the zone through `zone_district` (list, detail, filter, souvenir shop list), drops `zoneId` and `unknown_zone`; `zones` returns prefix and distritos
- [X] T026 [US7] Portal: distrito required for Costa Rica in `components/properties/address-fields.tsx`, `house-data-form.tsx` and the property create form; `PropertyBenefitsCard` («Completa el distrito», zone, «Estadía de hoy») on `app/[locale]/(app)/properties/[propertyId]/page.tsx`; `components/admin/business-form.tsx` drops the zone select and shows the derived zone or «Sin zona»
- [X] T027 [US7] e2e: update `e2e/helpers/staff.ts` `createBusiness` (no `zoneId`) and `e2e/specs/admin-businesses.spec.ts` (derived zone shown); add property distrito checks to `e2e/specs/benefits-host.spec.ts` *(`admin-businesses.spec.ts` shows the derived zone; `benefits-host.spec.ts` checks «Completa el distrito».)*

**Checkpoint**: zone and distrito rules hold in the API, import, portal and admin.

---

## Phase 5: User Story 2 - The guest sees Benefits and their code (P1)

**Goal**: the Benefits tab, home card and G4 page, server-rendered and upgraded on the stay link.

**Independent Test**: property link and stay link, during and outside a stay, with and without businesses.

### Tests first

- [X] T028 [P] [US2] API integration tests in `apps/api/test/integration/guest-benefits.test.ts`: `GuestGuide.benefits` null without zone, without businesses, with only `out` businesses or without a current offer; the list shows in-network businesses with offers in `lang`, distance order, first photo URL on the guest network media route, and runs in ≤ 3 queries with 50 businesses; `propertyLinkCode` follows research R9; `benefits/me` returns the session stay's code (including expired), 401 without cookie, 403 for a session of another guide; responses on the property link never contain access codes, points or reports (AC-SEC-001); the QR path matches `^[MhvVHz0-9 ]+$` and decodes to `{PANEL_ORIGIN}/v/{code}`
- [X] T029 [P] [US2] Guide unit tests in `apps/guide/test/benefits-pages.test.tsx`: tab bar order and conditions; home card states; G4 sections in order; chips as links with `?c=`; the code card states (active, upcoming, expired, none); the QR drawn only from a valid path; the code has an accessible name read character by character (FR-020); `/benefits` with `benefits: null` redirects home; `/explore` redirects to `/benefits`
- [X] T030 [P] [US2] Guide client test in `apps/guide/test/client-benefits.test.ts`: the session upgrade replaces the code card and fills points; the offline copy is stored and shown when the fetch fails; no access code is ever written to storage *(The guide tests have no DOM, so the session upgrade is covered end to end in `benefits-guide.spec.ts`; the unit test covers the offline copy, the QR check and the spelling.)*
- [X] T031 [P] [US2] e2e `e2e/specs/benefits-guide.spec.ts`: seeded La Fortuna property with two businesses; property link and stay link during a stay; outside a stay; chips without script; zone without businesses hides the tab; axe at 375 and 1280 px *(Uses its own e2e zone «Prueba Cartago» instead of La Fortuna; see plan.md, Deviations.)*

### Implementation

- [X] T032 [US2] API: `apps/api/src/benefits/benefits-read.service.ts` (zone of the property, in-network businesses with current offers via 027's `offerTimeline`, first photos, distances, code states), `qr.service.ts` (`QRCode.create` → `{ size, path }`), `apps/api/src/guest/benefits.controller.ts` (guide benefits list, network media, `me`), `guest-guide.service.ts` gains `benefits`; register in the guest module *(The current offer comes from a `LATERAL` join; see plan.md, Deviations.)*
- [X] T033 [US2] Guide: routes in `apps/guide/src/handler.tsx` (3–6 parts under `benefits`, Explore entry redirects to Benefits), `apps/guide/src/api-client.ts` calls, `components/benefits.tsx` (`BenefitsCode`, `QrImage`, `HowItWorksSteps`, `CategoryChips`, `BusinessCard`), `pages/benefits-pages.tsx` (G4), the Benefits tab in `components/layout.tsx` and card in `pages/guide-pages.tsx`; styles in the guide stylesheet with 023 tokens (C1, C2, C11, C12)
- [X] T034 [US2] Guide client: `apps/guide/src/client/benefits.ts` (session upgrade, offline copy in `localStorage`, QR built with `createElementNS`), loaded from `client/guide.ts`; `sw-rules.ts` unchanged except a test that Benefits pages are stored as pages
- [X] T035 [US2] Size check: add the Benefits page to `apps/guide/scripts/check-size.ts`; keep `guide.js` ≤ 15 KB gzip

**Checkpoint**: guests see Benefits and their code; budgets green.

---

## Phase 6: User Story 3 - The guest opens a business and shows the code (P2)

### Tests first

- [X] T036 [P] [US3] API integration tests in `apps/api/test/integration/guest-benefits-business.test.ts`: detail fields; open-now from hours and the property time zone; souvenir shops list only active souvenirs; out, other zone, no offer, Benefits hidden → 404 *(Built in `guest-benefits.test.ts`, business detail cases.)*
- [X] T037 [P] [US3] Guide unit tests in `apps/guide/test/benefits-business.test.tsx`: G5 sections and both variants; «Mostrar mi código» as a dialog trigger with a page link fallback; the code page (`/benefits/{id}/code`); no map without a pin or key; Instagram and TikTok as text pills *(Built in `benefits-pages.test.tsx`.)*
- [X] T038 [P] [US3] e2e additions to `e2e/specs/benefits-guide.spec.ts`: open a food business and a souvenir shop, show the code (dialog with focus in and back; page without script), axe on both variants and the dialog

### Implementation

- [X] T039 [US3] API: business detail in `benefits-read.service.ts` and `benefits.controller.ts`
- [X] T040 [US3] Guide: G5 and the code page in `pages/benefits-pages.tsx`, `OfferCallout`, `SouvenirGrid`, open-now label, `MapView` reuse from spec 026, directions links; the code dialog in `client/benefits.ts`

---

## Phase 7: User Story 6 - The host sees and extends a stay's code (P2)

### Tests first

- [X] T041 [P] [US6] API integration tests in `apps/api/test/integration/stay-benefit-code.test.ts`: `StayOverview.benefitCode` for code, no distrito, no zone, block; owner and admin extend to checkout + 30 and remove; + 31 and before checkout → 422; agent → 403; other workspace → 404; RLS refuses a direct update of `code` by `guidesk_app`
- [X] T042 [P] [US6] Portal unit tests in `apps/portal/test/benefit-code-block.test.tsx`: code, «Vale hasta», «Extender» only with `canExtend`, date limits, the missing-zone notice with its link *(Built as `apps/portal/test/benefit-code-block.test.ts` with React's server renderer, plus `benefits.test.ts` for the date limits.)*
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
- [X] T059 Remove what this spec replaces and run knip: `business.zoneId` uses, the zone select, `unknown_zone`, the Explore removed-route entry, the import's distrito warning *(knip clean; `unknown_zone`, the zone select and `business.zone_id` are gone; the Explore entry now redirects with `to`.)*
- [X] T060 Gates: `pnpm format:check` (whole repo), lint, typecheck, `pnpm test`, knip, db/api/worker integration, `lint:rls`, every e2e spec this spec touches, `size:check`, `bundle:check` *(All pass; one API integration flake that predates this spec is recorded in quickstart.md.)*
- [ ] T061 quickstart.md local run recorded; after merge, the staging check with «Prueba» data, recorded in quickstart.md *(Local run recorded in quickstart.md; the staging check runs after the merge and goes in the closeout PR.)*

## Dependencies

- Phase 2 blocks everything. US1 needs `0050`; US7 needs US1's triggers to show codes appearing on distrito changes.
- US2 needs US1 and US7; US3 needs US2's read service; US4 and US5 need US2's `me` endpoint; US6 needs US1.
- Polish last.

## Parallel examples

- Phase 2: T003–T006 together, then T010, T011 and T012 together.
- US1: T013, T014, T015 and T016 together.
- US7: T019–T022 together; T024 beside T023.

## Implementation strategy

MVP is US1 + US7 + US2: codes exist and guests see Benefits with their code. US3, US6, US4 and US5
follow in that order; each is committed on its own with its tests.
