# Research: Benefits code and points

Decisions for spec 028, with the reason and the alternatives considered. Facts about the existing
code come from a survey of `main` at `eaf6244` (spec 027 merged, plus its closeout).

## R1. Zones are circles; the pin gives the zone

- **Decision:** `zone` gains `code_prefix`, `center_latitude`, `center_longitude` and `radius_km`. A
  property's zone and a business's zone are the zone whose circle contains its pin, nearest center
  first when circles overlap (then the prefix that sorts first), and none outside every circle or
  without a pin. The zone is stored in `zone_id` on `property` and `business` by a `BEFORE` trigger
  (`located_zone`) on insert and whenever the pin moves, so nothing else can write it; a trigger on
  `zone` (`zone_circle_changed`) recomputes the rows that were in the zone or fall in the new
  circle's bounding box when a zone is added, moved, resized or removed. La Fortuna's prefix (`LF`),
  center and radius are seeded in the generated migration. The business form loses its zone field
  and shows the zone the pin gives.
- **What the zone is for:** the code prefix and grouping in the admin portal. Guests never see
  zones: G4 lists by distance from the house (R16).
- **Why:** the founder's decision of 2026-12-09 («tiene que ser con una cantidad de kms a la
  redonda, por que pensamos poder usar esta herramienta en el futuro en otros paises donde no se si
  existe el distrito»). A circle works in every country; the distrito list exists only for Costa
  Rica. Storing the zone keeps reads to a column and a foreign key, and the triggers keep it right
  for every writer (API, worker, import, seed).
- **Alternatives:**
  - a `zone_district` mapping from Costa Rica distritos (the first version of this spec): Costa
    Rica only, and the distrito would have to be required;
  - computing the zone on read (every read pays the zone scan, and the admin list could not group
    by zone without it);
  - PostGIS polygons (a new extension and drawn shapes, for a need a radius meets).
- **Data note:** a 027 business's chosen zone is replaced by its pin's in the backfill; a staging
  business without a pin shows «Sin zona». Staging data is synthetic.

## R2. The pin becomes required for new houses; the distrito stays optional

- **Decision:**
  - `propertyCreateSchema.pin` and the house-data `pin` become required in every country; every
    create route sends it (blank form, from a listing, import). The portal checks before sending
    and focuses the map picker with «Marca la ubicación de la casa en el mapa».
  - The spreadsheet import makes a row without a map link or coordinates, or with an unreadable one,
    a row error (`pin_required`, `link_not_understood`), so it is not imported. An unknown distrito
    stays a warning, as before this spec.
  - Existing rows are untouched (no `NOT NULL`, no backfill): a house without a pin keeps working,
    has no Benefits and shows «Marca la ubicación de la casa» in the portal.
  - The demo seed gives each demo property a pin. Neither demo house is in a zone, so their codes
    take the country prefix.
- **Why:** the founder's «Sí, ubicación obligatoria»; distances need the house's pin, and the
  distrito is not universal.
- **Alternatives:** a database `CHECK` (would fail on existing rows); blocking the guide until the
  pin is set (old houses would break).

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
- **Amended 2026-12-27 (founder):** validity is now from the code's creation to the end of
  checkout + 30, for every stay, still computed on read by `benefitCodeValidity` from the checkout,
  the time zone and `revoked_at`. The extension is gone; `extended_until` keeps its data and is no
  longer read (FR-003, FR-025).

## R4. Codes are created and revoked by database triggers

- **Decision:** a `SECURITY DEFINER` function `benefit_code_ensure(stay_id)` creates the code when the
  stay qualifies: status `active`, not `may_be_block`, not a duplicate, checkout day today or later in
  the property's time zone (`America/Costa_Rica` when unset), and a property with a pin. The prefix is
  the property's zone's, or its country code outside every zone (ADR-0014; zone prefixes are never
  country codes, so the two cannot clash). Triggers call it:
  - `AFTER INSERT OR UPDATE OF status, check_in_date, checkout_date, may_be_block, duplicate_of_id ON
    stay`: a stay that no longer qualifies by status, block or duplicate has its code revoked
    (`revoked_at = now()`); a qualifying stay without a code gets one;
  - `AFTER UPDATE OF latitude, longitude, country ON property`: ensure for the property's
    qualifying stays (a house that gets its pin gets its codes; a move revokes nothing).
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
  session; the API checks the code is valid now, the business is in the network and in the
  property's country, and the date is within the code's dates and not after today (amended
  2026-12-27: from the day the code was created, no longer the check-in day). Limits:
  `rate_limit_bucket` key `missing-purchase:{codeId}` at 5 per 24 hours, and a count of 20 per code.
- **Why:** Q8; plan §7.1 gives reports to the stay link only; A4 (spec 033) reads them.
- **Alternatives:** storing reports on the guest session (sessions are per device; the report
  belongs to the stay's code).

## R8. How the guide shows the code: server render plus a session upgrade

- **Decision:**
  - Guide pages stay shared-cacheable (`s-maxage=60`) and session-free (SEC-04 note). The server
    renders the property-link view: the businesses for the chosen distance and category (R16) and the
    code of the stay active now at the property (R9), or «Tu código aparece durante tu estadía»
    (since 2026-12-27, «Tu código aparecerá aquí cuando esté listo», for a stay with no code).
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
  and extensions. (Spec 040 made guide pages private and session-bound; extensions are gone since
  2026-12-27.)
- **Alternatives:** rendering the stay's code on the server with `private` pages (loses the CDN for
  every guide page during a stay, against the performance budget); inline SVG markup from the API
  (an injection surface).

## R9. Which stay the property link shows

- **Decision:** `stayForPropertyLink(stays, property, now)` in `packages/domain/src/benefits/`: among
  qualifying stays (R4) whose check-in day is today or earlier, keep those still before their
  checkout instant (checkout day at the stay's or property's checkout time, `23:59` when unset); show
  the one that started first. On a changeover day the departing stay is shown until its checkout
  time, then it drops out and the arriving one is shown (Edge Cases). Extensions do not keep a stay on
  the property link: they extend the code, not the stay. (Since spec 040 this rule serves only the
  host's «Estadía de hoy»; extensions are gone since 2026-12-27.)
- **Why:** the founder's rule that the property link shows the code during the stay, with a defined
  answer for overlaps.

## R10. Guest data for Benefits pages

- **Decision:**
  - `GuestGuide` gains `benefits: { propertyLinkCode } | null`: `null` when the property has no pin
    or no country, or no business in its country is in the network with a current offer (FR-009,
    Q12). The tab bar and the home card read it.
  - `GET v1/guest/guides/:publicId/benefits?lang=&scope=&category=&page=` returns the businesses of
    the house's country in the network with a current offer, filtered and grouped as R16 says, each
    with category, name, offer, distance and first photo; `GET .../benefits/businesses/:businessId`
    returns one business of that country with photos, hours, open-now, links, pin and, for a
    souvenir shop, its active souvenirs. Both are public and cached like the guide (`s-maxage=60`).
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
  - `StayOverview` gains `benefitCode`: `{ code, validUntil, extendedUntil, maxExtension, state,
    canExtend }` or `{ missing: "no_pin" | "no_country" | "not_a_stay" | "past_stay" }`.
  - `PUT v1/workspaces/:ws/stays/:stayId/benefit-code` with `{ extendedUntil: date | null }`, under
    `properties.manage` (owners and admins, like every stay write). `guidesk_app` gets `UPDATE
    (extended_until)` and an owner/admin policy; a `BEFORE UPDATE` trigger refuses a date outside
    checkout + 1 … checkout + 30 days, and any change to other columns.
  - **Amended 2026-12-27 (founder):** the route and `ExtendCodeControl` are removed;
    `benefitCode` is `{ code, state: "active" | "expired" | "revoked", validUntil }` (checkout +
    30) for every member. The grant, policy and trigger stay in the database, unused.
  - `GET v1/workspaces/:ws/properties/:propertyId/benefits` returns the zone (or none, when codes use
    the country code), whether the pin or the country is missing, and today's stay with its code,
    for the property page card («Estadía de hoy», «Marca la ubicación de la casa»).
  - New portal components: `BenefitCodeBlock` with `ExtendCodeControl` in `StayView`;
    `PropertyBenefitsCard` on the property page. The map picker becomes required in
    `house-data-form.tsx` and in the create forms (blank and from a listing); the listing flow gains
    the picker, so `new/listing` joins the picker routes for the Maps CSP (Q20).
- **Why:** reuse the stay and property pages until spec 032 redesigns them; agents can read codes
  (stay reads are open to members) but not write.

## R13. Admin changes from spec 027

- **Decision:** the business contract drops `zoneId`; the trigger sets the zone from the pin.
  `GET v1/admin/zones` returns each zone with `codePrefix`, `center` and `radiusKm`, so the business
  form shows the zone for the pin as it is placed («Sin zona» otherwise) without another request,
  using the same nearest-center rule (`zoneOfPin` in the portal). The list's zone filter and the
  souvenir shop list read the stored zone.
- **Why:** one rule for houses and businesses; no unused field left behind (plan §2.2).

## R14. Removed and replaced code

- `REMOVED_GUIDE_ROUTES`' Explore entry becomes a redirect to `/benefits` with the same end date
  (FR-019); the Benefits page itself sends guests home when Benefits is hidden.
- `businessInputSchema.zoneId`, the form's zone select, `business_zone_status_idx` and the
  `unknown_zone` refusal go; `business.zone_id` stays, written by the trigger only.
- The spreadsheet import's "map link not understood" warning becomes a row error, and a missing map
  link is a new row error.
- The guide's zone line («Comercios en La Fortuna») becomes «Descuentos en comercios cerca de la
  casa»; `GuestGuide.benefits.zoneName` goes.

## R15. No paid evals

- **Decision:** no file under the eval path filters changes: the new domain code lives in
  `packages/domain/src/benefits/`, not `packages/domain/src/guides/`; prompts, agent code and eval
  cases are untouched. The eval jobs run on the fake model; cost USD 0.

## R16. Guests see businesses by distance from the house

- **Decision:**
  - G4 lists the businesses of the house's country in the network with a current offer, measured
    from the house's pin: 10 km by default, chips for 25, 50 and 100 km, and «Todo el país». Under
    «Todos» they are grouped by category, nearest first, at most 6 a category with «Ver los N de
    {categoría} ›»; in one category, 24 a page with «Ver más».
  - The view lives in the page address (`?r=10|25|50|100|country`, `?c=` category, `?p=` page), so
    every chip is a plain link that works without script and pages stay shared-cacheable. The guide
    script keeps the guest's last distance in `sessionStorage` per guide link and, on a Benefits
    address without `?r=`, replaces it with that distance (FR-011a).
  - The query filters on an indexed bounding box on `business (country, latitude, longitude)` (the
    radius over 110 km a degree of latitude, a little more than the true 111 km so the box is never
    smaller than the circle, and over the cosine of the latitude for longitude),
    then computes the exact haversine distance (`geo_distance_m`, the same formula as
    `distanceMeters`) and ranks within each category with a window function, so one query returns
    the capped groups and each category's total. «Todo el país» skips the box; businesses without a
    pin come last there and never appear under a distance.
  - An empty distance says so and links to the next distance and to «Todo el país»
    (`nextRadius`).
- **Why:** the founder's «quiero que sea radius 10km pero el huesped debe tener la opcion de hacer
  ese radio mas grande a 25, 50, 100 y bien la opcion de ver por Categorias TODOS los negocios que
  existen por pais». A box on a b-tree index is enough for a country's network (hundreds to a few
  thousand businesses) without PostGIS.
- **Alternatives:** PostGIS with a GiST index (a new extension for a small table); computing every
  distance without a box (a scan of the country per request); keeping the radius only in script
  state (no link to share, and no view without script).
- **Performance:** the list query is one statement plus the Q12 check when it returns nothing; the
  integration tests cover the caps and paging, and the guide's server time stays inside the budget
  (plan §Performance).

