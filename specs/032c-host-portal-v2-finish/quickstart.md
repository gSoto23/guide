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

## Paid evals

| Date | Run | Suite | Cost (USD) | Result |
|---|---|---|---|---|
| — | — | — | — | — |

032c changes no eval path (research R11). Any CI-triggered run is logged here.
