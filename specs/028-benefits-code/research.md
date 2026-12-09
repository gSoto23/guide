# Research: Benefits code and points

Decisions for spec 028, with the reason and the alternatives considered. Facts about the existing
code come from a survey of `main` at `eaf6244` (spec 027 merged, plus its closeout).

## R1. Zones come from distritos through a mapping table

- **Decision:** a new network table `zone_district (district_code PK, zone_id)` maps each Costa Rica
  distrito to at most one zone; `zone` gains `code_prefix` (`^[A-Z]{2,3}$`, unique). A property's
  zone and a business's zone are found by joining their `district_code` to `zone_district`; nothing
  stores a zone on either row. `business.zone_id` and its index are dropped, and the business form
  loses its zone field. La Fortuna's prefix (`LF`) and its distritos are seeded in the custom
  migration; adding a distrito later is an `INSERT`, not a code change.
- **Why:** the founder's decision of 2026-12-09 («C y el distrito en cada propiedad debe ser
  obligatorio»): one rule for houses and businesses, no override. A join can never disagree with
  the mapping, while a stored zone would need a sync for every mapping change.
- **Alternatives:** a `zone_id` on `property` kept in sync by triggers (two sources of truth, and a
  mapping change rewrites many tenant rows); keeping `business.zone_id` as an override (the founder
  ruled out overrides).
- **Data note:** dropping `business.zone_id` loses nothing the mapping does not give back: every
  business already requires a distrito (spec 027). A staging business whose distrito is not mapped
  shows «Sin zona» until its distrito is added. Staging data is synthetic.

## R2. The distrito becomes required for Costa Rica addresses

- **Decision:**
  - `propertyCreateSchema` and the house-data `address` refine to "country `CR` needs a
    `districtCode`" (they already refuse a distrito without `CR`).
  - The spreadsheet import turns a Costa Rica row with a missing or unknown distrito from a warning
    (`unknown_district`, saved without distrito) into a row error (`district_required`,
    `unknown_district`), so the row is not imported.
  - Existing rows are untouched (no `NOT NULL`, no backfill); the portal shows «Completa el
    distrito» from the existing `country` and `districtCode` fields.
  - The demo seed writes each demo property's distrito (its postal code is already the distrito
    code: `60111` Cóbano, `10201` Escazú). Neither is in a zone, so demo guides show no Benefits.
- **Why:** the founder's requirement, without blocking existing properties or ones outside Costa
  Rica (`country` is any ISO code today; the distrito list only exists for Costa Rica).
- **Alternatives:** a database `CHECK` (would fail on existing rows); blocking the guide until the
  distrito is set (the founder asked for no hard block).

## R3. One code table, validity computed from the stay

- **Decision:** `benefit_code (id, workspace_id, stay_id, zone_id, code, extended_until, revoked_at,
  created_at)`. A partial unique index keeps one unrevoked code per stay; `code` is unique. Validity
  is computed on read from the stay's dates, the property's time zone and `extended_until`, by one
  domain function (`benefitCodeValidity`). The extension is clamped to checkout + 30 days, so a
  checkout that moves earlier shortens it (FR-003, Edge Cases).
- **Why:** dates change on every calendar refresh; computing validity means no sync job and no stale
  `valid_until`. `zone_id` records where the code was made, so a zone change never rewrites codes.
- **Alternatives:** stored `valid_from`/`valid_until` as in the plan's entity table (needs updating on
  each date change, in several write paths); a code column on `stay` (a revoked code would be lost,
  and a reactivated stay needs a new one).

## R4. Codes are created and revoked by database triggers

- **Decision:** a `SECURITY DEFINER` function `benefit_code_ensure(stay_id)` creates the code when the
  stay qualifies: status `active`, not `may_be_block`, not a duplicate, checkout day today or later in
  the property's time zone (`America/Costa_Rica` when unset), and the property's distrito in a zone.
  Triggers call it:
  - `AFTER INSERT OR UPDATE OF status, check_in_date, checkout_date, may_be_block, duplicate_of_id ON
    stay`: a stay that no longer qualifies by status, block or duplicate has its code revoked
    (`revoked_at = now()`); a qualifying stay without a code gets one;
  - `AFTER UPDATE OF district_code ON property`: ensure for the property's qualifying stays;
  - `AFTER INSERT ON zone_district`: ensure for the qualifying stays of properties in that distrito.
  The custom migration runs the same function over existing stays after the seed (FR-001 backfill).
- **Why:** stays are written in six places (manual stays and feeds in the API; the calendar refresh
  and the spreadsheet import in the worker; the demo seed; reactivation by a refresh), some on the
  request role and some on the system pool. A trigger covers all of them and any future one, inside
  the same transaction. The function runs as the table owner, so `guidesk_app` needs no write grant
  on `benefit_code`.
- **Alternatives:** an `ensureCodes` call in each write path (easy to miss one, and the worker and
  API would each need it); a periodic sweep (codes would appear late, and a cashier could meet a stay
  without one).

## R5. Generating the code in PostgreSQL

- **Decision:** `benefit_code_draw(prefix)` in PL/pgSQL builds 8 symbols from
  `23456789ABCDEFGHJKMNPQRSTVWXYZ` by rejection sampling: it reads random bytes from
  `uuid_send(gen_random_uuid())`, uses only the 14 bytes not fixed by the UUID version and variant,
  accepts a byte below 240 (8 × 30) and takes it modulo 30, and draws another UUID when it runs out.
  `benefit_code_ensure` inserts and retries on a unique violation of `code`. The TypeScript side
  (`packages/domain/src/benefits/code.ts`) holds the same alphabet for parsing and normalizing typed
  codes (FR-005); an integration test checks that drawn codes parse and use every symbol.
- **Why:** `gen_random_uuid()` uses PostgreSQL's strong random source (`pg_strong_random`), which is
  cryptographic, and needs no extension (the plan forbids new ones; `pgcrypto` is not installed).
  Rejection sampling removes modulo bias (ADR-0014).
- **Alternatives:** `pgcrypto`'s `gen_random_bytes` (a new extension); `random()` (not
  cryptographic); generating in TypeScript and passing codes to the triggers (triggers cannot take
  arguments from every caller).
- **Test:** 100,000 draws; a chi-square test per position (29 degrees of freedom, critical value
  for p = 0.0001 ≈ 66.15), all 30 symbols seen, and the format regex (SC-002).

## R6. The points ledger and its never-below-zero rule

- **Decision:** `points_entry (id, workspace_id, benefit_code_id, points, source, source_id,
  created_at)`, `points <> 0`, `source IN ('purchase','redemption')`. A `BEFORE INSERT` trigger locks
  the code row (`FOR UPDATE`) and refuses an entry that would take the sum below zero
  (`points_balance_negative`). Entries are append-only (no `UPDATE` or `DELETE` grants; a trigger
  refuses both except the cascade from the code). `pointsForPurchase(totalCrc) = floor(totalCrc /
  1000)` lives in `packages/domain/src/benefits/points.ts` for spec 029.
- **Why:** plan §6 (a ledger per code, no colón value, never below zero). Locking the code row
  serializes concurrent redemptions without a balance column to keep in sync.
- **Alternatives:** a `balance` column (two sources of truth); checking in the API only (a second
  writer could pass the check concurrently).

## R7. Missing-purchase reports

- **Decision:** `missing_purchase_report (id, workspace_id, benefit_code_id, business_id,
  purchase_date, approx_amount_crc, note, status, created_at)` with checks (amount 1–5,000,000, note
  ≤ 500, status `pending`/`reviewed`). `POST v1/guest/benefits/missing-purchases` needs the stay-link
  session; the API checks the code is valid now, the business is in the property's zone and in the
  network, and the date is within the code's dates and not after today. Limits: `rate_limit_bucket`
  key `missing-purchase:{codeId}` at 5 per 24 hours, and a count of 20 per code.
- **Why:** Q8; plan §7.1 gives reports to the stay link only; A4 (spec 033) reads them.
- **Alternatives:** storing reports on the guest session (sessions are per device; the report
  belongs to the stay's code).

## R8. How the guide shows the code: server render plus a session upgrade

- **Decision:**
  - Guide pages stay shared-cacheable (`s-maxage=60`) and session-free (SEC-04 note). The server
    renders the property-link view: zone, businesses and the code of the stay active now at the
    property (R9), or «Tu código aparece durante tu estadía».
  - On the stay link, the guide's script calls `GET v1/guest/benefits/me` (session cookie,
    `no-store`) and replaces the code card with the stay's own code and state, fills the points row,
    and enables «¿Falta una compra?». This is the pattern access codes use today (`reveals`).
  - The client keeps the last code and QR in `localStorage` for offline use (FR-018, SEC-04
    amendment); access codes are never stored.
  - The QR travels as data, not markup: the API returns `{ size, path }`, an SVG path built from the
    `qrcode` library's module matrix (`QRCode.create`), and the guide draws `<svg><path d></svg>`
    (server) or builds it with `createElementNS` (client). The path is checked against
    `^[MhvVHz0-9 ]+$` before use, so no markup is ever injected.
- **Why:** a shared cache cannot hold per-stay content; on most days the property link's code is the
  guest's code, so the first paint is already right, and the upgrade only matters on changeover days
  and extensions.
- **Alternatives:** rendering the stay's code on the server with `private` pages (loses the CDN for
  every guide page during a stay, against the performance budget); inline SVG markup from the API
  (an injection surface).

## R9. Which stay the property link shows

- **Decision:** `stayForPropertyLink(stays, property, now)` in `packages/domain/src/benefits/`: among
  qualifying stays (R4) whose check-in day is today or earlier, keep those still before their
  checkout instant (checkout day at the stay's or property's checkout time, `23:59` when unset); show
  the one that started first. On a changeover day the departing stay is shown until its checkout
  time, then it drops out and the arriving one is shown (Edge Cases). Extensions do not keep a stay on
  the property link: they extend the code, not the stay.
- **Why:** the founder's rule that the property link shows the code during the stay, with a defined
  answer for overlaps.

## R10. Guest data for Benefits pages

- **Decision:**
  - `GuestGuide` gains `benefits: { zoneName, propertyLinkCode } | null`: `null` when the property
    has no zone or the zone has no business in the network with a current offer (FR-009, Q12). The
    tab bar and the home card read it.
  - `GET v1/guest/guides/:publicId/benefits?lang=` returns the businesses (in the network, in the
    zone, with a current offer), each with category, name, offer, distance and first photo;
    `GET .../benefits/businesses/:businessId?lang=` returns one business with photos, hours,
    open-now, links, pin and, for a souvenir shop, its active souvenirs. Both are public and cached
    like the guide (`s-maxage=60`).
  - Network photos get a guest route `GET v1/guest/media/network/:imageId/:variant` (302 to a signed
    URL, like the existing guest media route), only for images of businesses or souvenirs shown to
    guests; the service worker already caches `/api/v1/guest/media/` first.
  - The current offer comes from a `LATERAL` join on `business_offer` (the latest version whose
    `valid_from` has passed), the same rule as 027's `offerTimeline()` but inside the list query;
    reads use the system handle, as the other guest reads do (no `guidesk_app` grant on network
    tables changes).
- **Why:** reuse 027's offer rules and the guest media pattern; no N+1: the query count is fixed
  (six at most) whatever the number of businesses.

## R11. Distance and open-now

- **Decision:** `distanceMeters(a, b)` (the haversine helper already in `maps/links.ts`, radius 6,371 km) and
  `formatDistance(meters, locale)` (`800 m` under 1 km, `2,4 km` with one decimal above, through
  `Intl.NumberFormat`); `isOpenNow(hours, timeZone, now)` reads 027's `businessHoursSchema` (up to
  two ranges a weekday; a range that closes after midnight counts on the next day). All in
  `packages/domain/src/benefits/`.
- **Why:** server-computed, no script, testable (FR-013, FR-014).

## R12. Host portal

- **Decision:**
  - `StayOverview` gains `benefitCode`: `{ code, validUntil, extendedUntil, maxExtension, state }`
    or `{ missing: "no_zone" | "no_district" }`.
  - `PUT v1/workspaces/:ws/stays/:stayId/benefit-code` with `{ extendedUntil: date | null }`, under
    `properties.manage` (owners and admins, like every stay write). `guidesk_app` gets `UPDATE
    (extended_until)` and an owner/admin policy; a `BEFORE UPDATE` trigger refuses a date outside
    checkout + 1 … checkout + 30 days, and any change to other columns.
  - `GET v1/workspaces/:ws/properties/:propertyId/benefits` returns the zone, whether a distrito is
    missing, and today's stay with its code, for the property page card («Estadía de hoy», «Completa
    el distrito»).
  - New portal components: `BenefitCodeBlock` with `ExtendCodeControl` in `StayView`;
    `PropertyBenefitsCard` on the property page; the distrito becomes required in
    `house-data-form.tsx`, `address-fields.tsx` and the property create form when the country is
    Costa Rica.
- **Why:** reuse the stay and property pages until spec 032 redesigns them; agents can read codes
  (stay reads are open to members) but not write.

## R13. Admin changes from spec 027

- **Decision:** the business contract drops `zoneId`; `BusinessesService` derives the zone by
  joining `zone_district`; `GET v1/admin/zones` returns each zone with `codePrefix` and
  `districts`, so the business form shows the zone for the chosen distrito («Sin zona» otherwise)
  without another request. The list's zone filter and the souvenir shop list follow the join.
- **Why:** one rule for houses and businesses (founder, 2026-12-09); no unused field left behind
  (plan §2.2).

## R14. Removed and replaced code

- `REMOVED_GUIDE_ROUTES`' Explore entry becomes a redirect to `/benefits` with the same end date
  (FR-019); the Benefits page itself sends guests home when Benefits is hidden.
- `business.zone_id`, its index, `businessInputSchema.zoneId`, the form's zone select and the
  `unknown_zone` refusal go.
- The spreadsheet import's "saved without distrito" warning for Costa Rica rows goes (it becomes an
  error).

## R15. No paid evals

- **Decision:** no file under the eval path filters changes: the new domain code lives in
  `packages/domain/src/benefits/`, not `packages/domain/src/guides/`; prompts, agent code and eval
  cases are untouched. The eval jobs run on the fake model; cost USD 0.
