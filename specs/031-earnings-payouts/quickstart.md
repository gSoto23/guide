# Quickstart: Earnings and payouts

## Local checks

```bash
pnpm --filter @guidesk/domain exec vitest run test/money
pnpm --filter @guidesk/db exec vitest run -c vitest.integration.config.ts test/integration/money.test.ts
pnpm --filter @guidesk/api exec vitest run -c vitest.integration.config.ts test/integration/money-*.test.ts
pnpm --filter @guidesk/worker exec vitest run -c vitest.integration.config.ts test/integration/statement-close.test.ts test/integration/collections-tick.test.ts
E2E_SPECS="earnings admin-collections admin-payouts provider-statement" bash scripts/e2e-ci.sh
```

Then the full gates before the PR: format, lint, typecheck, build, `lint:rls`, knip, unit,
integration (db, api, worker), e2e, the portal `bundle:check`.

## Scenarios

1. **Close**: purchases in November at two businesses and a redemption at a shop → run the close
   for November → one statement each, totals equal to their lines; rerun → nothing changes; owners
   get one email each; the shop's total is negative.
2. **Late and corrected**: a purchase made 30 November arrives on 2 December → December's statement
   has it as a late adjustment; a purchase corrected after the close → December has the difference.
3. **Collections**: mark one statement paid (passkey) → «Pagado el …»; leave one unpaid past the
   10th → «Vencido» and one reminder on the 11th and one on the 15th → «Llamar» → record the call.
4. **Earnings**: a purchase with a 2 % host share → Ganancias shows it «Comercio aún no paga»; mark
   its statement paid → «Por pagar el {último día hábil del mes del día hábil 45}».
5. **Details**: save SINPE Móvil after the step-up → masked; owners get the email; an invitado is
   refused.
6. **Payout**: two hosts payable (₡9,400 with details; ₡3,000) and one without details (₡6,000) →
   A6 shows Listo, Pasa a {mes}, Faltan datos; «Pedir datos»; export (passkey) → the CSV holds one
   row; «Marcar como pagados» → Ganancias shows «Pagado el …»; the owners get the email.

## Staging

To be run with the founder after merge, with synthetic businesses and hosts only. No real business
or host receives a statement, reminder or payout before the accounting advisor's review, OQ-01 and
Guidesk's real collection account (spec, top note).
