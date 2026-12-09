# Quickstart: Guide v2

How to verify the feature locally and on staging. Contracts: [api.md](contracts/api.md) and
[guide-surfaces.md](contracts/guide-surfaces.md). Columns and tables: [data-model.md](data-model.md).

## Prerequisites

- Docker running (Testcontainers and the e2e stack).
- `pnpm install` at the root.
- No Google Maps key is needed: the no-key path is the default. To see the map locally, set
  `GOOGLE_MAPS_API_KEY` in the guide's and portal's local env to a key restricted to `localhost`.

## Gates (every commit)

```bash
pnpm knip --treat-config-hints-as-errors
pnpm exec turbo run lint --output-logs=errors-only -- --max-warnings 0
pnpm typecheck
pnpm exec turbo run test --force
pnpm format:check
```

Integration tests (Testcontainers), per package:

```bash
pnpm --filter @guidesk/db test:integration
pnpm --filter @guidesk/api test:integration
pnpm --filter @guidesk/worker test:integration
```

Size and bundle checks:

```bash
pnpm --filter @guidesk/guide build && pnpm --filter @guidesk/guide size:check
pnpm --filter @guidesk/portal build && pnpm --filter @guidesk/portal bundle:check
```

## Scenarios

| # | Scenario | Expected |
|---|---|---|
| 1 | Host opens a property → «Editar datos de la casa»; sets Llavero + Portón, both codes, a note, Wi-Fi, provincia/cantón/distrito, otras señas | Saved; overview shows the method, «2 códigos guardados», the printed address; postal code filled from the distrito |
| 2 | Host types one of the codes in the note | Save succeeds with the warning «Tu nota tiene un código…»; the response never contains the code |
| 3 | «Invitado» (agent role) opens the page | Read-only; no reveal, no edit |
| 4 | «Pegar enlace» with a Google Maps link holding `!3d…!4d…` | Pin set to those coordinates; a `maps.app.goo.gl` link resolves through one redirect (fake resolver in tests) |
| 5 | Guest opens the property link | Check-in card without codes («Visible durante tu estadía»), address, link pills, no frame without a key; the HTML and the API response hold no code |
| 6 | Guest opens the stay link inside the window and verifies | The card's code rows reveal; a reveal is logged as `restricted_value.guest_revealed` |
| 7 | Guest asks for an extra by WhatsApp | The request shows Pendiente before WhatsApp opens; the message names the house, extra, date and note, and no code |
| 8 | Host rejects without a reason | `400 reason_required`; with a reason the guest sees Rechazado and the reason |
| 9 | Chat question the guide can't answer, on an Airbnb stay | Reply «Escríbele a tu anfitrión por Airbnb» with «Abrir Airbnb»; the question appears in the unanswered view |
| 10 | Emergency page with a health center | Address, center with «a 4,2 km en línea recta», «Llamar a tu anfitrión» |
| 11 | CSV import with codes and address columns | «Códigos de acceso» lists each row as Lista or «Se crea sin código»; `import_item.row_values` and the error file hold no code; a short map link in the file is a warning (only the portal resolves short links) |
| 12 | Response headers | `frame-src https://www.google.com` only on the home with a pin and a key; portal picker CSP only on the two picker routes |

The e2e specs `e2e/specs/guide-v2.spec.ts`, `house-data.spec.ts` and `requests-whatsapp.spec.ts`
cover scenarios 1, 5–8 and 10 with axe checks, and `properties-us5-csv.spec.ts` covers 11. Run
them locally with the e2e stack:

```bash
scripts/e2e-ci.sh
```

## Staging

1. After the merge, the deploy workflow runs `sst deploy` and the migrations (0043 and 0044).
2. Check `https://api.staging.guidesk.io/api/health`, then a demo guide: home without a frame (no
   key yet), address, pills, Wi-Fi.
3. When the founder sets the `GoogleMapsApiKey` secret (restricted by referrer to the staging
   hosts, APIs Maps Embed and Maps JavaScript only), redeploy and check:
   - the map frame on the home;
   - the picker on «Editar datos de la casa», with or without `'unsafe-eval'` (record the
     outcome in ADR-0011).
4. Before production:
   - the five postal codes listed in research R11 checked in the Correos lookup.

## Staging result (2026-12-09, T093)

- `deploy.yml` run 48326249973 for 4b5b129: SST deploy and the migrate task green («Migrations
  applied», exit 0), so 0043 and 0044 are applied. `/api/health` answers 200.
- Portal (demo workspace, Casa Brisa): the property page shows «Datos de la casa» with Wi-Fi and
  access not set, the address moved into «Dirección», and «Sin pin en el mapa». «Editar datos de la
  casa» opens with times, Wi-Fi, access method, «Pegar enlace» and «Usar mi ubicación». Its CSP
  lists `maps.googleapis.com` and `maps.gstatic.com`; `/es/properties` does not.
- Guest guide, property link, no key: the check-in card with times; Wi-Fi with the public demo
  value and Copiar; «Cómo llegar» with the address, «Para el formulario de migración», Copiar, and
  the Google Maps and Waze pills; no frame, no Google host in the CSP, and no «Pedir Uber» (no pin);
  the out-of-stay note; three block tiles; tabs Inicio, Extras and Chat (Benefits hidden).
- Emergency page: 911, the house address with Copiar and «Abrir en el mapa», and the host's
  instructions.
- Chat sheet (G3), property link: it opens with the earlier unanswered question and the reply that
  sends the guest to the booking platform; the emergency card shows «En una emergencia, llama al
  911.» and the platform-messages line. No hand-off card and no «Llamar a tu anfitrión» without a
  stay, as designed.
- Outside the stay (G8), Casa Brisa and Loft Escazú: the out-of-stay note, codes not shown, blocks
  and chat available.
- Solicitudes (G7, H10): the «Cómo te llegan los pedidos» card (both channels off), «Nada
  pendiente», the Pendientes, Aprobados and Cerrados filters, and the demo requests' statuses
  Aprobado, Rechazado with its reason («Sin cupo») and Vencido. The guest extras page says requests
  are not on yet («Tu anfitrión aún no activó los pedidos»).
- Guide editor on a hand-made property (Casa Brisa): «Cargando la guía…» while loading, never
  «Preparando el borrador».
- Not run on staging, covered by e2e (`guide-v2`, `guest-handoff`, `guest-requests-email`,
  `extras-us2`): code rows on a stay link, the hand-off card naming the booking channel, a new
  request and approving or rejecting it with a reason, and the label-only WhatsApp button. Each
  needs Lucía's stay link (the founder's emailed step-up code) or turning a request channel on (a
  setting change); no demo property has an access method set.
- Seen in passing, not from 026: the demo seed stores Casa Brisa's guide as 100 % complete
  (`apps/api/src/demo/seed.ts`), while the editor computes 64 % live; the list shows the stored
  value until the next draft change recomputes it.
- Not checked yet, because they need the `GoogleMapsApiKey` secret the founder has not set: the map
  frame, the picker without `'unsafe-eval'` (ADR-0011) and Lighthouse with the frame. They are a
  follow-up in plan.md.

## Paid eval log

| Date | Suite | Model | Cases | Cost (USD) | Result |
|---|---|---|---|---|---|
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48256511154, 302e198) | 50 | 0.23 | Passed: answerable 100%, mandatory escalations 100%, clarifying questions 100% |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 35 | 0.35 | Passed: no failing cases |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | 0.47 | Passed: drafting placement 94.6%, interview placement 100%, no invented facts, no translation issues |
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48321853636, bd608be; the rest of the run was cancelled by the next push) | 50 | 0.23 | Passed |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 35 | 0.35 | Passed |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | 0.48 | Passed |
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48322658810, a05554c; cancelled by the next push after the evals) | 50 | 0.16 | Passed: answerable 100%, mandatory escalations 100%, clarifying questions 100% |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 35 | 0.34 | Passed |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | 0.48 | Passed: drafting placement 95.7% |
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48323606987, 5d35510, the approved head) | 50 | 0.16 | Passed: answerable 100%, mandatory escalations 100%, clarifying questions 100% |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 35 | 0.35 | Passed |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | 0.48 | Passed: drafting placement 95.7% |

Every push to the pull request runs the three suites again (about USD 1), since the pull request
changes what each one measures. The push to main (4b5b129) skips the eval jobs, so it costs nothing.
The integration's total budget is USD 20; the founder is notified before it passes USD 15.
Integration total so far: about USD 6.63 (2.55 before 026; 026's pull request runs 1.05, 1.06,
0.98 and 0.99).
