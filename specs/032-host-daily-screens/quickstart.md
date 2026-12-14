# Quickstart: Host daily screens (032a)

## Local checks

```bash
export PATH="$HOME/.cache/node/corepack/v1/pnpm/12.18.0:$PATH"
pnpm typecheck && pnpm lint && pnpm knip
pnpm --filter @guidesk/db exec vitest run -c vitest.integration.config.ts test/integration/host-screens.test.ts
pnpm --filter @guidesk/api exec vitest run -c vitest.integration.config.ts test/integration/home.test.ts test/integration/questions.test.ts test/integration/property-month.test.ts test/integration/requests-summary.test.ts
pnpm --filter @guidesk/portal exec vitest run
E2E_SPECS="specs/host-home.spec.ts specs/host-questions.spec.ts specs/host-extras.spec.ts specs/brand-shell.spec.ts" bash scripts/e2e-ci.sh
```

## Scenarios (synthetic data)

1. **Menu.** As an owner: eight entries in order; as an invitado: no Ganancias. At 320 px the bar
   reads Inicio · Propiedades · Estadías · Más with whole labels; Más lists the rest.
2. **Landing.** Signing in lands on `/home`; `/es/requests` lands on `/es/extras`.
3. **Inicio.** With a stay arriving today, one leaving tomorrow, two pending requests, one
   unanswered question and a purchase this month: the four tiles, «Hoy» and «Mañana», «Aprobar
   2 pedidos ›», «Responder 1 pregunta ›», the steps count. As an invitado: no «Este mes», no
   payout step.
4. **Propiedades.** Four houses, one unpublished guide: «Todas (4)», «Guía sin terminar (1)»;
   search by district; «Guía publicada» and «Guía al N %».
5. **Propiedad.** Tabs on every sub-page; «Ver» code after step-up (owner), covered with no
   «Ver» (invitado); «Estadía de hoy» with the code; the month card with ₡ only for owners.
6. **Preguntas.** Save an answer to «Wi-Fi» with no other changes: published, «Resueltas». With
   another unpublished change: the warning, «Guardar sin publicar» keeps it in the draft. An
   answer with the keybox code: the warning first. Discard: «Descartada». As an invitado: discard
   only.
7. **Extras.** Approve one, reject one with a reason; «Ver aprobados y rechazados»; change the
   WhatsApp number; «Este mes» counts; «Catálogo por propiedad» edits a house.

## Staging (after merge, with the coordinator)

Run scenarios 1–7 on the staging demo or a test workspace, synthetic data only, and leave the
data as found.

### Day 1 (2026-12-14), read-only half

The coordinator checked `0d9931c` in the founder's account at desktop width (1243 px), together
with 032b's T033.

| # | Result |
|---|---|
| 1 | Pass: eight entries, Inicio, Propiedades, Estadías, Preguntas, Extras, Ganancias, Analítica, Ajustes. Invitado and 320 px not checked (covered by `shell-nav.test.ts` and `brand-shell.spec.ts`) |
| 2 | Pass: `/es/requests` lands on `/es/extras` |
| 3 | Pass: the four tiles, «Llegadas y salidas», «Por hacer» and «Primeros pasos 4 de 5» |
| 4 | Pass: five cards, «Todas (5)» and «Guía sin terminar (1)» |
| 5 | Pass: seven tabs. Fail, fixed in the follow-up PR: the Resumen said «Arma tu guía · Listo — 0% completa» beside the guide card's «10 % completa». The house now shows the score as it is, and opening the guide refreshes the stored one the grid reads. It had lagged because a shared block changed it without an edit in this house |
| 6 | Not run (write check) |
| 7 | Pass: «Pedidos» and «Catálogo por propiedad». Write steps not run |

Also seen on the way:
- Analítica: «Ver en Preguntas» links to `/es/questions` (pass).
- Analítica (30 days, all houses) showed «Solicitudes hechas 2» beside «Por estado» En espera 2 and
  Vencidas 2. «En espera» was the count of requests made, so each request counted twice. «Por
  estado» now lists only where requests went (fixed in the follow-up PR).
- From T039 (031): «Dispositivos con sesión abierta» showed «San Jos%C3%A9», because CloudFront
  sends the city URL-encoded; it is decoded at sign-in and on display. The P5 purchase day wrapped
  to «10 / dic»; it now keeps one line.
