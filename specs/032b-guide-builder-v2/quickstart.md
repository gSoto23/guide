# Quickstart: Guide builder v2 (032b)

## Local checks

```bash
export PATH="$HOME/.cache/node/corepack/v1/pnpm/12.18.0:$PATH"
pnpm typecheck && pnpm lint && pnpm knip
pnpm --filter @guidesk/db exec vitest run -c vitest.integration.config.ts test/integration/guide-builder.test.ts
pnpm --filter @guidesk/api exec vitest run -c vitest.integration.config.ts test/integration/guide-builder.test.ts test/integration/shared-blocks-houses.test.ts test/integration/listing-apply.test.ts test/integration/assistant-tests-cap.test.ts
pnpm --filter @guidesk/portal exec vitest run
E2E_SPECS="specs/guide-builder.spec.ts specs/guide-preview.spec.ts specs/shared-blocks.spec.ts specs/add-property.spec.ts" bash scripts/e2e-ci.sh
```

## Scenarios (synthetic data)

1. **Builder**:
   - Desktop: two panes, with «Bienvenida y check-in» first and fixed.
   - Drag «Wi-Fi» above «Reglas», then do the same with the keyboard. Each move is announced.
   - Set a block photo. The guest block page shows it after publishing.
   - Phone: the list first, and a block opens its page.
2. **Fixed block**: «Bienvenida y check-in» opens with «Pasos» and the link to «Editar datos de
   la casa». It has no handle, no delete and no sharing.
3. **Sharing**:
   - Share «Reglas» from house A with B. Edit it in B and publish; the dialog names A, and A and B
     show the change.
   - A new house D does not get it. With «Todas las casas, también las nuevas», a new house E
     does.
   - «Hacer una copia» in B keeps B's text.
4. **AI help**:
   - The card reads «N de 30 este mes».
   - «Leer el anuncio» with pasted text adds unreviewed items and counts one.
   - At the cap, the card names the renewal date.
   - «Leer un manual» opens the reader.
5. **«Más»**: Versiones, Traducciones and Datos protegidos each come back with «‹ Guía». The old
   uploads address lands on the builder.
6. **Preview**:
   - With a keybox code, only the stay view shows «••••», and the others show the method.
   - English switches the text.
   - Ask a test question: a bubble and its source chip. The month's reply count is unchanged.
   - The 31st test today is refused.
7. **Add property**:
   - The page shows two options.
   - A three-row template (one keybox house without its code) gets the review columns, «Se crea
     sin código», then «Crear 3 propiedades».
   - The error file has empty code and Wi-Fi password columns.
   - `/es/properties/new/listing` lands on `/es/properties/new`.

## Paid evals

The staging fixes (#102) changed the assistant's knowledge and the guide evals' runner, so CI
ran those suites on the real model. Extraction ran on the fake model (USD 0).

| Date | Suite | Model | Cases | Cost (USD) | Result |
|---|---|---|---|---|---|
| 2026-12-14 | agent | `claude-opus-5-5` (CI run 49308214700, 051a9e4; cancelled by the next push after the evals) | 50 | 0.23 | Passed: every target at 100% |
| 2026-12-14 | agent | `claude-opus-5-5` (CI run 49309325046, 1d23d4e, the approved head) | 50 | 0.20 | Passed: every target at 100% |
| 2026-12-14 | guide | `claude-opus-5-5` (same run) | 106 | 0.46 | Passed: drafting placement 95.7%, interview placement 100%, no invented facts, no translation issues |

The push to main (56acf5f) skips the eval jobs. Integration total so far: about USD 7.52 of 20
(6.63 before #102, then 0.89).

## Staging (after merge, with the coordinator)

Run scenarios 1–7 on a test workspace with synthetic data, and leave the data as found. The
«Leer el anuncio» check and one test question call the AI.

### Day 1 (2026-12-14), read-only half

The coordinator checked `0d9931c` in the founder's account at desktop width (1243 px), together
with 032a's T036.

| # | Result |
|---|---|
| 1 | Pass: two panes, «Bienvenida y check-in» first, marked fija, with no handle. Dragging: see the write half |
| 2 | Pass: no handle on the fixed block. Fail, fixed in the follow-up PR: its «Lo que los huéspedes preguntan y aún falta aquí» listed ids such as `arrival.access_steps` (see below) |
| 3 | Pass: a shared block shows «Compartido · 5 casas». New houses D and E and «Hacer una copia» are left to `shared-blocks-houses.test.ts` (US3 #4, US3 #5, «Todas las casas») and `guide-us7-shared.spec.ts`, to keep staging data as it is |
| 4 | Pass: «0 de 30 este mes» with Entrevista, Leer el anuncio, Borrador and «Leer un manual», and «No se descuenta de las respuestas del chat». «Leer el anuncio»: see the write half |
| 5 | Pass: Versiones, Traducciones, «Datos protegidos (0)» and Despublicar; `/guide/uploads` lands on the builder |
| 6 | The stay view hides «Los códigos solo se ven con el enlace de estadía»; «••••» not checkable (the house has no access code). Fail, fixed in the follow-up PR: «Inglés» set `lang=en` but every label stayed Spanish («Llegada», «Esta sección aún no tiene contenido revisado.», «Salida antes de las 11:00»). The guest's labels now follow the preview's language; block text follows the guide's English translation where there is one. The test question: see the write half |
| 7 | Pass: two options, «A mano» and «Con la plantilla»; `/es/properties/new/listing` lands on `/es/properties/new`. The three-house import is left to `properties-us5-csv.spec.ts` and the CSV integration tests |

The ids came from the catalogs: topic keys such as `"arrival.access_steps"` held a dot, and the
portal's build (next-intl precompile) splits keys on dots, so a lookup by the whole id found
nothing. Unit tests read the JSON as written and passed. The topics now nest, a catalog test
refuses a key with a dot, and the house Resumen's «Falta:» and the publish warnings had the same
fault.

The preview shows the check-in card and the blocks. It has no «Cómo llegar», maps, Uber, Benefits
card or «Tu guía» list: H7 shows the guide's content as each guest gets it, not the guest guide's
whole page.

### Day 1 (2026-12-14), write half

The coordinator ran the write checks on `0d9931c` in the founder's account, house «Casa Prueba La
Fortuna», and restored what they changed.

| # | Result |
|---|---|
| 1 | Pass: dragging Wi-Fi below «Normas de la casa» by mouse set «cambios sin publicar»; with focus on «Mover: Wi-Fi», ArrowUp put it back, announced as «Movido a la posición 1 de 8.» |
| 4 | Pass: «Leer el anuncio» filled Descripción, «Reglas de la casa» and Amenidades, each with «Guardar esta parte»; saving Reglas took the card to «1 de 30 este mes», Normas to «por revisar» and the guide to 12 %. «Quitar» on the item put Normas back to «faltan 5 datos» and the guide to 10 % |
| 5 | Pass at 570 px (Chrome's narrowest window): the list first, the builder's «Más» opens upward without covering «Publicar», and the bottom bar's «Más» lists Preguntas, Extras, Ganancias, Analítica and Ajustes |
| 6 | Fail, fixed in the follow-up PR: «¿A qué hora es el check-in?» got the hand-off with no source, though the guide shows «Entrada desde las 15:00». A new guide's arrival holds only house facts, and the assistant's knowledge left fact items out of their sections, so an answer from the check-in time had no section to cite and failed the citation check. Guest chat and test chat share this path. Fact items now carry the house's current value in their section |
| 6 | Not reproduced: «Respuestas: 7 de 1500 este mes» read 8 right after the test question. Since `7ea8265` (in `0d9931c`) the test job writes no reply count (`assistant-test.test.ts` checks it), and the counter sums guest replies only. The property link's chat answers without a stay, so a guest reply in the same minutes is the likely source. To confirm, read the counter, ask one test question, and reload |

Nits:
- The «Leer el anuncio» sheet crowded its title against «Cerrar»; the title now takes the
  room left of the button (fixed in the follow-up PR).
- «Quitar» asks with the browser's own confirm, as four other guide actions do (versions, locked
  fields), not the app's dialog. Left for 032c.
- Moving a block back to where it was still shows «cambios sin publicar»: the flag records an
  edit, not a difference from the published guide. Left for 032c.

Left on staging: the draft shows «cambios sin publicar» with the published content, one AI help
(1 de 30) and one test question used today.

### Day 2 (2026-12-14), re-check of #102

The coordinator checked `56acf5f` (#102 deployed) in the founder's account, 14:50–14:53 UTC. All
pass.

| Fail | Result |
|---|---|
| Topic ids | Pass: the house Resumen reads «Falta: Cómo entrar, Contraseña de Wi-Fi, Aire acondicionado» |
| «Inglés» | Pass: with `lang=en` the preview shows «Arrival», «Check-in 15:00 · Check-out 11:00», «Welcome and check-in», «This section has no reviewed content yet.», «House rules» and «Up to 4 guests» |
| Score | Pass: «Arma tu guía» reads «10% completa», as the guide card does |
| Check-in answer | Pass: the test chat answers «¡Hola! El check-in es a partir de las 15:00. ¡Te esperamos!» with the chip «Bloque: Llegada y acceso» (Casa Prueba La Fortuna) |
| Reply counter | Closed, not reproduced: «Respuestas: 8 de 1500 este mes» before the test question (14:50:05), after it (14:50:31) and at 14:52:59 |

Nit for 032c: the answer's chip names the block «Llegada y acceso» (the guest catalog), while the
builder calls it «Bienvenida y check-in».

Left on staging: Casa Prueba La Fortuna's draft still shows «cambios sin publicar» from the
reorder (the 032c nit above).
