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

## Paid eval log

| Date | Suite | Model | Cases | Cost (USD) | Result |
|---|---|---|---|---|---|
| 2026-12-09 | agent | `claude-opus-5-5` (CI run 48256511154, 302e198) | 50 | 0.23 | Passed: answerable 100%, mandatory escalations 100%, clarifying questions 100% |
| 2026-12-09 | extraction | `claude-opus-5-5` (same run) | 35 | 0.35 | Passed: no failing cases |
| 2026-12-09 | guide | `claude-opus-5-5` (same run) | 106 | 0.47 | Passed: drafting placement 94.6%, interview placement 100%, no invented facts, no translation issues |

Every push to the pull request runs the three suites again (about USD 1.05), since the pull
request changes what each one measures; the merged head's run is logged after the merge.
The integration's total budget is USD 20; the founder is notified before it passes USD 15.
Integration total so far: about USD 3.60 (2.55 before 026, plus 1.05).
