# Quickstart: Host portal v2, finish (032c)

How to check 032c locally and on staging. Use synthetic data only.

## Prerequisites

- The repo's local setup: the docker-compose Postgres for tests, never the one on port 5432.
- `pnpm install`. Then build the packages the apps read from `dist`:
  `pnpm turbo run build --filter=@guidesk/guest-ui --filter=@guidesk/contracts --filter=@guidesk/i18n --filter=@guidesk/domain`.

## Automated checks

| Check | Command | Expect |
|---|---|---|
| Types, lint, format | `pnpm typecheck && pnpm lint && pnpm format:check` | Pass |
| Unit | `pnpm test` | Pass, including `packages/i18n` block-name equality and the portal's confirm, chart and redirect tests |
| API integration (whole suite) | `pnpm --filter @guidesk/api exec vitest run -c vitest.integration.config.ts` | Pass, including analytics (role matrix, network numbers, perf) and preview (views, no codes, no writes) |
| Worker integration | `pnpm --filter @guidesk/worker exec vitest run -c vitest.integration.config.ts` | Pass (chat chip uses the new names) |
| Guide app | `pnpm --filter @guidesk/guide test && pnpm --filter @guidesk/guide size:check` | Pass; HTML unchanged apart from the block names |
| Portal bundle | `pnpm --filter @guidesk/portal bundle:check` | Every route within budget |
| Unused code | `pnpm knip` | Only Finder copies listed |
| e2e | `analytics`, `settings`, `guide-preview`, `guide-builder`, `a11y`, `desktop-layout`, `brand-shell`, `plan-us1`, `plan-us4`, the chat and guest specs that name blocks | Pass |
| Fake evals | `EVAL_LLM=fake pnpm --filter @guidesk/evals-agent eval` and `…/evals-guide eval` | Pass, unchanged |

## Scenarios

1. **Analítica, owner.** Seed a house with:
   - 3 stays that checked in during the last 30 days, 2 of them with opens;
   - 5 stay-link opens;
   - 4 questions: 3 answered, 1 `not_confident`;
   - 2 purchases of ₡10 000 at 10 % (one at a business with 2 purchases), plus 1 cancelled.

   Expect on «Analítica»:
   - «Aperturas por reserva» 1,7 with «2 de 3 estadías abrieron la guía»;
   - «Preguntas respondidas» 75 %, «Preguntas sin respuesta» 1;
   - «Compras» 2, «Ventas en la red» ₡20 000, «Ahorraron» ₡2 000;
   - «Tus ganancias» equal to the seeded earnings;
   - the business with 2 purchases listed first.
2. **Analítica, invitado.** Same seed, signed in as an invitado. There is no «Tus ganancias» tile,
   and the `/analytics` response has no `earningsCrc` key.
3. **Filters.** Choose the house and «Últimos 7 días». The address carries both, a reload keeps
   them, and the numbers match the seed for 7 days. Open `/es/properties/{id}/analytics`: it lands
   on `/es/analytics?propertyId={id}`.
4. **Ajustes, owner.**
   - Change «Tono» to «Formal», edit «Instrucciones» and the urgent phone, then «Guardar»:
     «Ajustes guardados.»
   - Reload, and the values are kept.
   - In «Equipo», invite an invitado (step-up as today).
   - Open `/es/settings/plan`, `/assistant`, `/members` and `/workspace`, and check where each
     lands.
5. **Ajustes, invitado.** Asistente is read-only, and there is no Plan and no Equipo. Extras
   shows the channel summary with «Cambiar en Ajustes ›».
6. **Preview.** For a house with a pin, a cover, Wi-Fi, a keybox and published blocks, check
   each view against the guest page in that state:
   - stay: masked codes and sample dates;
   - property: the stay-link message;
   - outside: the ended message and the out-of-stay note.
   - «Cómo llegar» shows the Google map (staging has the Maps key since 2026-12-14), with the
     Google Maps, Waze and «Pedir Uber» pills below; Waze opens in a new tab.
   Then:
   - Open «Electrodomésticos y cómo usarlos» from the tiles and come back.
   - Read the house's opens before and after: unchanged.
   - Search the preview response for the keybox code: absent.
7. **Builder.**
   - Move a block down and back: «cambios sin publicar» clears.
   - «Quitar» an item: the app's dialog opens, and Escape keeps the item.
   - Publish a shared block that fills a missing topic: the house grid's score changes.
8. **Names.** In es and en, the arrival block reads «Bienvenida y check-in» / «Welcome and
   check-in»:
   - in the builder, the preview and the guest tile;
   - in the chat chip after asking a guest question about check-in.

## Staging

After merge and deploy:
- the coordinator runs scenarios 1–8 on staging, read and write halves, with the founder's
  account and synthetic houses, and restores what it changes;
- results are logged below as Day 1.

### Day 1 (2026-12-14)

The coordinator checked `4256341` (deploy run 49364343770) on 14 Dec, 18:55–19:35 UTC, in the
founder's account, as owner of the test workspace, with synthetic data only. It ran the read and
write halves.

| # | Result |
|---|---|
| 1 | Pass: «Todas, 30 días» shows «Aperturas por reserva 25,3 · 3 de 6 estadías abrieron la guía», «72 % · 70 de 97», «Sin respuesta 14», «Compras 2 · Ventas ₡59 000 · Ahorraron ₡5 900 · Tus ganancias ₡1 475», one business in the bars, topics with «Bienvenida y check-in 19», and extras «2 · 67 %» |
| 2 | Not run: no invitado account. `analytics-*` integration tests cover the hidden earnings |
| 3 | Pass: the house and 7 days go in the URL (`?period=7&propertyId=…`), and a reload keeps them; `/es/properties/{id}/analytics` lands on `/es/analytics` with the house chosen. Question Q1 below |
| 4 | Pass: Formal, instructions and a synthetic urgent phone saved («Ajustes guardados.»), kept after a reload, and the guest emergency page showed «Llamar a tu anfitrión» with that number; then restored. `/settings/plan`, `/assistant`, `/members` and `/workspace` land on `#plan`, `#asistente`, `#equipo` and `/settings/account#espacio`. The invite was not run: it needs a real email and a passkey step-up (`settings-*` e2e cover it) |
| 5 | Not run: no invitado account. Extras' «Cambiar en Ajustes» goes to `/es/settings#asistente` |
| 6 | Pass: sample dates, the Benefits sample «EJEMPLO» with a masked code, Google Maps, Waze and «Pedir Uber» in new tabs, «Electrodomésticos y cómo usarlos» opens and comes back, and opens stay 3 before and after. Fail F1: the map showed Google's «not authorized … with empty referer». Fail F2: «Fuera de una estadía» looked like the property view. The keybox search was not run (no house has a keybox code). Question Q2 below |
| 7 | Pass: «Quitar» opens the app's dialog with focus inside, and Escape keeps the item. Fail F3: on Casa Brisa, a block moved down and back left «cambios sin publicar» on, and «Publicar» made version 4; Casa Prueba La Fortuna keeps the flag after an owner's open. The shared-block publish was not run, so five houses' live guides stay as they are |
| 8 | Pass: «Bienvenida y check-in» / «Welcome and check-in» in the builder, the preview and the guest tile, in es and en; the chat chip reads «De la guía: Bienvenida y check-in» |

Left on staging: Casa Brisa republished as version 4 with the same content, one guest chat reply
used, and everything else restored.

**F1, the map in the preview.** The preview's frame had no `src`, so its document was
`about:blank`, and Chrome sends no Referer from it; the key allows only the staging hosts as
referrers. The frame now uses `srcdoc`, whose requests carry the portal's origin (checked in
Chromium against a stand-in host: none before, `https://<portal>/` after). The key's rules stay
as they are.

**F2, «Fuera de una estadía».** The view differed from the property view only in the code slots
(«Tu estadía terminó.»), and the test houses have no codes. It now also shows the banner a guest
gets from an ended stay link, «Este enlace de estadía terminó. Esta es la guía pública de la
casa.».

**F3, «cambios sin publicar».** A read-only look at Casa Prueba La Fortuna (19:50 UTC) found one
version, 1 of 9 Dec, and one shared block, «Parqueo y transporte», whose only item «Piscina» is in
the draft. The live version predates it, so the flag is right there: publishing would add that
item. The check compared the home and «Normas de la casa», not that block. Casa Brisa's flag was
off before the move although its draft differed. The flag was last written before 032c: 032b's
code didn't set it when a block's houses changed, and the fan-out never touches it. The move made
the guide compare again, and version 4 published the difference. Two fixes follow:
- opening the builder now sets the flag both ways, so an old «off» corrects itself;
- the fan-out now puts a section's shared blocks after its own items, by position and then ID, as
  a publish does. It used to add a block where it was published, so two blocks in one section
  published in the other order left a live guide that differed from its draft. Staging has one
  shared block, so this didn't cause Day 1's results; it is fixed with them.

**Q1, «0 % · 0 de 1» with «Sin respuesta 0».** As specified (Q4): «respondidas» divides the
answered questions by every guest question, and «Sin respuesta» counts only Preguntas' reasons
(no information in the guide, or the monthly reply limit). The question counted was the older
reply «I can't confirm this from the guide.»: the chat drafted an answer that failed its checks
and handed the guest off. Preguntas doesn't list those, since the guide has the information. If the
check-in answer came after this read (scenario 8 ran later), a reload should read «50 % · 1 de 2».

**Q2, the Wi-Fi password in every view.** As on the guest page: a Wi-Fi password the host made
public goes to every link (feature 004 FR-018, spec 032c FR-021), so the property link shows
«DEMO-1111» too.

### Day 2 (2026-12-14), re-check of #105

The coordinator re-checked `90455a8` (deploy run 49377092807) read-only, 19:55–20:05 UTC.

| Check | Result |
|---|---|
| F1 | Pass: Casa Prueba La Fortuna's stay view shows the Google map with its pin, and the Google Maps, Waze and «Pedir Uber» pills below. Casa Brisa has no pin, so it shows only the Google Maps and Waze pills, as expected |
| F2 | Pass: «Fuera de una estadía» starts with «Este enlace de estadía terminó. Esta es la guía pública de la casa.» |
| F3 | Pass: Casa Prueba keeps «cambios sin publicar»; «Piscina» is in both previews, and only Publicada adds «Todavía no está traducido.» (below). Casa Brisa shows no flag |
| Q1 | Pass: Casa Prueba, «Últimos 7 días»: «Preguntas respondidas 50 % · 1 de 2 preguntas de huéspedes», «Preguntas sin respuesta 0» |
| New | Fail: the live Spanish guest page shows the shared item «Piscina» with «Todavía no está traducido.» |

**The «Piscina» note.** The live copy of the shared item has no Spanish text, so the guest page
shows the source-language text with the note; the draft has a current Spanish text. A machine
translation is stored as current and goes into the draft, but the worker never refreshed the
shared block's «cambios sin publicar». A block published before its translation arrived kept
reading as published: the builder showed no change, and a house's publish didn't publish the
block again. Three fixes:
- the translation job refreshes the block's flag after it stores a translation;
- a house's publish compares each block's draft with its published copy, rather than reading
  the stored flag;
- opening the builder corrects the blocks' stored flags, so the existing block on staging shows
  «cambios sin publicar» after the deploy.

Casa Prueba is not republished. Publishing it, or any house that shows the block, publishes the
block's Spanish text to every house that inherits it; that waits for the founder.

### Day 3 (2026-12-14), re-check of #106

The coordinator re-checked `9b78835` (deploy run 49386149439) at about 20:40 UTC, read-only, then
published Casa Prueba La Fortuna at about 20:55 UTC with the founder's approval.

| Check | Result |
|---|---|
| Casa Prueba's builder | Pass: «cambios sin publicar» shows for the house. The block's own flag shows nowhere in the portal by design; the house flag and the publish dialog carry it |
| «Publicar» dialog | Pass: it names the shared block and the three other published houses it reaches. Houses whose guide isn't published (POAS) aren't listed, because their live copy doesn't change |
| Casa Brisa | Pass: no flag; its published «Parqueo y transporte» shows «Piscina» without the note |
| Publish | Pass: version 2 is live, the flag cleared, and the live Spanish page shows «Piscina» without «Todavía no está traducido.»; the block went to the three other published houses |

032c is closed on staging. A NIT from the dialog is on the follow-up list in `tasks.md`.

## Paid evals

| Date | Run | Suite | Cost (USD) | Result |
|---|---|---|---|---|
| 2026-12-14 | #105 CI (run 49371296383) | guide | 0.47 | Pass: every target met |
| 2026-12-14 | #108 CI (run 49397553228) | guide | 0.47 | Pass: every target met (drafting placement 94.6%) |

032c changes no eval path (research R11). Any CI-triggered run is logged here. #105's fan-out fix
changed `packages/domain/src/guides/`, which triggers the guide evals; #108's redaction fix
changed `packages/domain/src/properties/restricted-values.ts`, which does too. The integration
total is now about USD 8.46 of the USD 20 budget.
