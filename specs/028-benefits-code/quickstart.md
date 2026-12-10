# Quickstart: Benefits code and points

How to see spec 028 working, locally and on staging. Synthetic data only.

## Prerequisites

- The repository set up as in the README, with the e2e PostgreSQL and Mailpit containers running.
- Migrations applied: `pnpm --filter @guidesk/db migrate`.
- La Fortuna seeded with prefix `LF`, center 10.47089, −84.64535 and radius 10 km (data-model.md).

## 1. Codes appear for stays (US1, US7)

1. Sign in to the portal as a host and create a Costa Rica property with its pin in La Fortuna
   (paste `10.4720, -84.6430` under the map).
2. Add a manual stay from today to three days from now. Open it: «Código de beneficios
   LF-XXXX-XXXX · Vale hasta …» appears, with «Extender».
3. Try to save a new property without a pin, in any country: the form stops at the map with «Marca
   la ubicación de la casa en el mapa», and the API answers `422`. The distrito can stay empty.
4. Move the pin to Sámara (outside every zone): the stay keeps its `LF-` code; a new stay gets a
   `CR-` code, and the property page says «Sin zona».

## 2. The guide shows Benefits (US2, US3)

1. In the admin portal (staff with a passkey), create two businesses with pins in La Fortuna (the
   form shows «Zona: La Fortuna» once the pin is placed), each with a current offer, one of them a
   souvenir shop with a souvenir, and a third business 30 km away.
2. Open the property link: the tab bar reads Inicio · Benefits · Extras · Chat and the home page has
   the Benefits card with the code.
3. Open Benefits: QR, code, «Válido hasta …», «Cómo funciona», «Descuentos en comercios cerca de la
   casa», the distance chips (10 km chosen) and the category chips, and the two near businesses
   grouped by category with distances. Choose «50 km»: the third business appears. Choose «Todo el
   país»: every business in Costa Rica. Choose «Souvenirs» without script: only the shop stays.
4. Leave Benefits and come back: the last distance is kept for the session.
5. Choose a distance and category with nothing in it: «No hay comercios … a menos de … km de la
   casa», with links to the next distance and to «Todo el país».
6. Open a business: offer, «Abierto ahora»/«Cerrado ahora», hours, address, map (when the Maps key
   is set), «Mostrar mi código» (a sheet, or a page without script).
7. Take every business out of the network: the Benefits tab and card disappear and `/benefits`
   redirects home. `/explore` redirects to Benefits while it is shown. A house without a pin never
   shows Benefits, and its property page says «Marca la ubicación de la casa».

## 3. Points and missing purchases (US4, US5)

1. Open the stay link on a phone: the code card shows the stay's code and «Tus puntos · 0 puntos».
2. Insert two points entries for the code with the integration test helper (`+12`, `+8`) and one of
   `-15`: Mis puntos says «Tienes 5 puntos». An entry of `-6` is refused (`points_balance_negative`).
3. Send «¿Falta una compra?» with a business, a date in the stay and ₡15.000: «Lo revisamos». The
   sixth report of the day is refused.
4. Open Mis puntos on the property link: «Tus puntos se ven con tu enlace de estadía».

## 4. Extending a code (US6)

1. As the owner, extend the code to checkout + 30 days: the guide shows the new date. Checkout + 31
   is refused.
2. As an agent, open the stay: the code shows without «Extender»; the API answers `403` to a `PUT`.

## Automated checks

- Unit: `pnpm --filter @guidesk/domain test` (code alphabet, parsing, validity, property link, points,
  distance, hours).
- Integration: `pnpm --filter @guidesk/db exec vitest run -c vitest.integration.config.ts` (triggers,
  draw distribution, ledger, RLS) and the same for `@guidesk/api` (guest and host endpoints, the
  authorization matrix, admin zone changes) and `@guidesk/worker` (calendar refresh and spreadsheet
  import create and revoke codes).
- RLS lint: `pnpm --filter @guidesk/db lint:rls` with the e2e database URL.
- e2e: `benefits-guide.spec.ts`, `benefits-points.spec.ts`, `benefits-host.spec.ts`, plus the admin
  specs that change (`admin-businesses.spec.ts`), with axe at 375 and 1280 px.
- Budgets: `pnpm --filter @guidesk/guide size:check`, the portal `bundle:check`, Lighthouse CI for the
  Benefits page.

## Local run (2026-12-09, T017, T060, T061, T067)

On the branch after the radius rework and the fixes from the auditor's review of `8b4e892`
(T068), against the repo's docker-compose databases (the e2e database on port 55491):

| Check | Result |
|---|---|
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | Pass |
| `pnpm knip` | Pass (only untracked Finder copies are reported locally) |
| `pnpm test` | Pass: domain 533, portal 210, guide 108, api 67, worker 23 and the other packages. The sandbox's audio test timed out once under the parallel run; it passes alone (122 of 122) and this branch does not touch the sandbox |
| DB integration | Pass: 130 tests, including the triggers, the draw, the points ledger and RLS |
| API integration | Pass: 640 of 640, including 20 reports per code under parallel requests and the host card's reads under RLS |
| Worker integration | Pass: 197 tests, including codes through calendar refreshes and the spreadsheet import with pins |
| `lint:rls` | Pass: every tenant or request-reachable table has forced row-level security |
| `size:check` (guide) | Pass: guide total 19.7 KB, a rendered Benefits page with script and styles 18.6 KB (budget 150 KB gzip) |
| `bundle:check` (portal) | Pass: every route within 175 KB gzip |
| e2e | Pass: 24 specs on the final build with a fresh database: `benefits-guide`, `benefits-host`, `benefits-points`, `admin-businesses`, `admin-souvenirs`, `picker-routes`, `house-data`, `house-data-errors`, `guide-steps-documents`, `guide-v2`, `guide-us1` to `guide-us7`, `a11y`, `desktop-layout`, `properties-us1-blank`, `us2-listing`, `us3-calendar`, `us5-csv` and `us6-lifecycle`. Earlier runs caught the listing route missing from the Permissions-Policy picker list and axe measuring the desktop sheet mid-animation (both fixed); `admin-businesses` failed once at the offer editor's «Cambiar oferta» step, which this branch does not touch, and passed on the rerun (listed as a follow-up) |

**200-stay refresh (T017).** Measured on the first build, when zones came from distritos: one
refresh that adds 200 reservations, five runs each after a warm-up, in a La Fortuna house and in a
house outside any zone (where the trigger then only checked whether the stay qualified): median
39 ms against 27 ms, so about 12 ms more per 200 new stays (0.06 ms a stay). That is above the
plan's informative 10 % in relative terms, and small next to reading the feed itself. This compares
the branch with itself, not with `main`, whose stays have no trigger at all; refreshes that only
move or keep stays add no code inserts. Not measured again after the radius rework: the trigger now
reads the stored `zone_id` instead of joining distritos, and a house outside every zone gets a
country-prefixed code, so it pays the La Fortuna cost.

**Paid evals.** None: no file under the eval path filters changed (research R15). Cost USD 0; the
integration total stays at about USD 6.63 of 20.

## Staging check (after merge)

1. The deploy runs the two migrations; `zone` has `LF` with its center and 10 km radius, and staging
   houses and businesses with pins in La Fortuna show that zone.
2. With «Prueba» businesses only, open a test property's guide on the property link and check the
   Benefits tab, a business page and the code; record the result here, with what was created.

## Staging result (2026-12-09, T069)

Times are UTC (the merge landed at 00:36 on 2026-12-10 UTC, 18:36 on 2026-12-09 in Costa Rica).
Nothing was created or changed on staging: every check below only reads.

- `deploy.yml` run 48441166628 for the merge commit 23d3975: SST deploy green, and the migrate task
  printed «Migrations applied» with exit 0 at 00:41, so `0049` and `0050` are applied (the `LF`
  zone row, 10.47089 / −84.64535, 10 km, comes from `0049`). `/api/health` answers 200.
- Headers: `/es/properties/new/listing` is served with `geolocation=(self)` and the Maps hosts in
  `script-src`; `/es/calendar` keeps `geolocation=()` (Q20).
- The demo workspace's four houses (one imported from CSV, one from a listing, two made by hand)
  have no map pin, so each property page's «Guidesk Benefits» card shows «Marca la ubicación de la
  casa» with the link to «Editar datos de la casa» (FR-008b).
- Loft Escazú's guide on the property link has only «Home» and «Extras» in its tab bar, and
  `/benefits` answers 302 back to the guide's home: no pin, no Benefits (Q12).
- Not checked on staging:
  - The zone list itself (`GET /v1/admin/zones`, staff only) and step 2 with «Prueba»
    businesses, which needs the admin portal. The founder's staff grant on staging is done
    (2026-12-09); the admin sign-in still needs a passkey on the founder's account in the
    implementer's browser, as for 027's staff steps.
  - A house with a pin in La Fortuna: that means editing the demo workspace's house data, which
    this check does not do.

  The local run above covers these (integration and the three Benefits e2e specs).

## Staging step 2 (2026-12-09, Costa Rica time)

Run after 027's staff steps, which created «Prueba · Soda El Volcán» in La Fortuna (027
quickstart). The four existing demo houses were not touched.

**The test house on staging.** The founder decided on 2026-12-09 to create a labeled test house in
the founder's «Demo · Guidesk» workspace and leave it there:

- «Casa Prueba La Fortuna», made by hand («Empezar desde cero»):
  - address: Alajuela, San Carlos, La Fortuna, with the otras señas «Prueba: casa de ejemplo para
    staging, 300 m este del parque central»;
  - pin pasted as `10.4690, -84.6400`;
  - 4 guests, Spanish and English.
- A stay added by hand: 9–12 December 2026, 2 guests, the fictional guest «Huésped Prueba», channel
  «Directa». No contact details.
- Its guide: version 1, published with no interview and nothing beyond the house data. It is 10 %
  complete; the publish dialog lists «Cómo entrar», «Cómo contactarte» and «Pasos de salida» as
  warnings, which do not block publishing.

It is staging's standing house for Benefits checks: a house with a pin in La Fortuna, a stay and a
code, without editing the demo houses. Keep it. After 12 December, add a new stay by hand for the
next check.

**Result: pass.**

- Property page: the «Guidesk Benefits» card shows «Zona: La Fortuna», and «Estadía de hoy» shows
  9 dic – 12 dic with an `LF-` code and its letter-by-letter reading.
- Guide on the property link, Home: the tab bar has Home, Benefits and Chat. The «Guidesk Benefits»
  card shows the stay's code with «Valid until December 12» and says points show on the stay link
  (the clarification on points: the property link gets only the code, during a stay). The address block has
  Google Maps, Waze and Uber links to the pin.
- Benefits tab:
  - the code and how it works;
  - the 10 / 25 / 50 / 100 km and «Todo el país» filters and the categories;
  - «Prueba · Soda El Volcán», Comida, «a 320 m», «10 % de descuento».

  «Prueba · Souvenirs Arenal» has no offer and is not in the list.
- Business page:
  - the discount with its condition («Prueba: en consumo de comida»);
  - the hours, with «Cerrado ahora», which is correct: it opens only Monday and Tuesday, and the
    check ran on a Wednesday;
  - the address, and «Cómo llegar» to Google Maps.
- «Mostrar mi código»: the code, its reading, «Válido hasta el 12 de diciembre» and the QR («Código
  QR de tu código Benefits»).
- Not checked: the stay link (points and the missing-purchase report). Its share link, and the
  code, are left out of this file.
