# Quickstart: Benefits code and points

How to see spec 028 working, locally and on staging. Synthetic data only.

## Prerequisites

- The repository set up as in the README, with the e2e PostgreSQL and Mailpit containers running.
- Migrations applied: `pnpm --filter @guidesk/db migrate`.
- La Fortuna seeded with prefix `LF` and its approved distritos (data-model.md).

## 1. Codes appear for stays (US1, US7)

1. Sign in to the portal as a host and create a Costa Rica property with distrito `21007` (La
   Fortuna, San Carlos).
2. Add a manual stay from today to three days from now. Open it: «Código de beneficios
   LF-XXXX-XXXX · Vale hasta …» appears, with «Extender».
3. Try to create a Costa Rica property without a distrito: it is refused with «Elige el distrito».
4. Change the property's distrito to one outside every zone: the stay keeps its code; a new stay
   gets none, and the stay page says the property needs a zone.

## 2. The guide shows Benefits (US2, US3)

1. In the admin portal (staff with a passkey), create two businesses in distrito `21007`, each with
   a current offer, one of them a souvenir shop with a souvenir.
2. Open the property link: the tab bar reads Inicio · Benefits · Extras · Chat and the home page has
   the Benefits card with the code.
3. Open Benefits: QR, code, «Válido hasta …», «Cómo funciona», chips and the two businesses with
   distances. Choose «Souvenirs» without script: only the shop stays.
4. Open a business: offer, «Abierto ahora»/«Cerrado ahora», hours, address, map (when the Maps key
   is set), «Mostrar mi código» (a sheet, or a page without script).
5. Take both businesses out of the network: the Benefits tab and card disappear and `/benefits`
   redirects home. `/explore` redirects to Benefits while it is shown.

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

## Local run (2026-12-09, T017, T060, T061)

On the branch, against the repo's docker-compose databases (the e2e database on port 55491):

| Check | Result |
|---|---|
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | Pass |
| `pnpm knip` | Pass (only untracked Finder copies are reported locally) |
| `pnpm test` | Pass: domain 532, portal 210, guide 96, api 67, worker 23 and the other packages |
| DB integration | Pass: 125 tests, including the triggers, the draw, the points ledger and RLS |
| API integration | 636 of 637 in the full run. The one failure, `locked-fields` «adds a field with its value encrypted», found the 4-digit test code `4821` in the guide editor's response, most likely inside a random ID; the test predates this spec, and the file passed 3 of 3 runs alone. Listed as a follow-up |
| Worker integration | Pass: 196 tests, including codes through calendar refreshes and the spreadsheet import |
| `lint:rls` | Pass: every tenant or request-reachable table has forced row-level security |
| `size:check` (guide) | Pass: guide total 18.9 KB, a rendered Benefits page with script and styles 17.7 KB (budget 150 KB gzip) |
| `bundle:check` (portal) | Pass: every route within 175 KB gzip |
| e2e | Pass: `benefits-guide`, `benefits-host`, `benefits-points`, `admin-businesses`, `picker-routes`, `house-data`, `house-data-errors`, `guide-steps-documents`, `guide-v2`, `a11y`, `properties-us5-csv`, `properties-us1-blank` |

**200-stay refresh (T017).** One refresh that adds 200 reservations, five runs each after a warm-up,
in a La Fortuna house and in a house outside any zone (where the trigger only checks whether the
stay qualifies): median 39 ms against 27 ms, so about 12 ms more per 200 new stays (0.06 ms a
stay). That is above the plan's informative 10 % in relative terms, and small next to reading the
feed itself. This compares the branch with itself, not with `main`, whose stays have no trigger at
all; refreshes that only move or keep stays add no code inserts.

**Paid evals.** None: no file under the eval path filters changed (research R15). Cost USD 0; the
integration total stays at about USD 6.63 of 20.

## Staging check (after merge)

1. The deploy runs the two migrations; `zone` has `LF` and its distritos.
2. With «Prueba» businesses only, open a test property's guide on the property link and check the
   Benefits tab, a business page and the code; record the result here, with what was created.
