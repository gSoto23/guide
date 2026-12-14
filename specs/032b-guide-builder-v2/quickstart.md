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

## Staging (after merge, with the coordinator)

Run scenarios 1–7 on a test workspace with synthetic data, and leave the data as found. The
«Leer el anuncio» check and one test question call the AI.
