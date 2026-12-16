# Quickstart: check card billing (034b)

The contracts are in [billing-api.md](contracts/billing-api.md) and
[payments-port.md](contracts/payments-port.md). Everything below runs on the simulated gateway and
synthetic data.

## Automated

```bash
pnpm --filter @guidesk/domain test
```

```bash
pnpm --filter @guidesk/integrations test
```

```bash
pnpm --filter @guidesk/api test:integration
```

```bash
pnpm --filter @guidesk/worker test:integration
```

| Criterion | Where it is proven |
|---|---|
| SC-001 no card data | API test: every table and the captured logs, after a save, hold no card number and no token in clear |
| SC-002 one charge per month | Worker tests: two runs at once, a timeout then a retry, a redeploy between the call and its answer; the simulated gateway holds one paid order |
| SC-003 only confirmed results | Port and API tests: forged, replayed and altered returns; a wrong amount |
| SC-004 amounts | Domain tests, and the receipt's lines in the worker test |
| SC-005 nothing stops | API test: with a month failed, the guide, the stay link, Benefits, the chat's contact and the houses answer exactly as before. Worker test: at the 50-reply cap the chat hands over to the host |
| SC-006 under 2 minutes | e2e: an owner saves a card and moves a house to Pro |
| SC-007 30 days' notice | Admin API test and worker test |

## The month's example (US3)

Worker test with a fixed clock: 1 Pro house for a 31-day month and 1 Business house for 10 days give
USD 5.00 + USD 3.23 = USD 8.23, one paid order and one receipt.

## On staging, after the merge

1. «Ajustes › Plan › Agregar tarjeta»: save the test card that approves. The card shows with its brand
   and last four digits.
2. Move a house to Pro. The reply cap and the month's estimate change at once.
3. «Cuentas y planes» in the admin portal: the account shows the card; the list filters «Tarjeta
   falló».
4. «Cobros» in the admin portal: «Empezar a cobrar desde» offers no month less than 30 days away.
   **Leave it unset**: setting it emails every owner with a paid house.

A charge cannot run on staging until a first month set there has passed, so the charge, the
declines and the receipt are proven by the worker tests.
