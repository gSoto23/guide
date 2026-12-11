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

## Gates (T038, 2026-12-10)

Run on `3438490` with the repo's docker-compose database and Mailpit, a fresh database for each
integration suite and for the e2e run, and synthetic data only.

| Gate | Result |
|---|---|
| `format:check` | Pass (the only warnings are untracked Finder copies, never committed) |
| `lint` | Pass |
| `typecheck` | Pass |
| `build` | Pass |
| knip | Pass after removing four exports only their own files used (`statementDisplay`, `TEST_COLLECTION_INSTRUCTIONS`, `SECOND_REMINDER_AFTER_DAYS`, `STATEMENT_CLOSE_HOUR`) |
| Unit | Pass: domain 612, portal 272, guide 134, integrations 98, api 72, ui 58, emails 38, contracts 29, worker 23, vault 17, evals 10, i18n 5. Sandbox 122 when run alone; inside the full turbo run one audio test timed out at 5 s under load, a timing flake in code 031 doesn't touch |
| DB integration | Pass: 203 tests, including the earnings trigger and the device-time clamp (SEC-P3-01) |
| API integration | 768 of 772 on the first run. The 4 failures were tests: `money-payouts` put businesses in Guatemala, the country `guest-benefits` keeps empty (moved to Guyana); `admin-access` lacked 031's step-up routes; `provider-access` expected a past month without an issued statement (FR-044 answers 404, so the test now issues one). After the fixes, those files and every money and provider suite: 70 of 70 |
| Worker integration | Pass: 220 tests, including the close, the collections tick and the queue options |
| `lint:rls` | Pass |
| `bundle:check` (portal) | Pass: Ganancias 146.7 KB gzip, «Cobros a comercios» and «Pagos a hosts» 150.6 KB, the workspace settings 146.7 KB, of 175 KB; 031's three pages added to the budget |
| `size:check` (guide) | Pass: `guide.js` 11.4 of 15 KB gzip |
| e2e | Pass: 14 specs, 27 tests, on the built app with a fresh database: `earnings`, `admin-collections`, `admin-payouts`, `provider-statement`, `provider-purchase`, `provider-redeem`, `bookings-after`, `admin-access`, `admin-accounts`, `admin-businesses`, `admin-souvenirs`, `us5-lifecycle`, `desktop-layout` and `a11y` |

After the review of PR #97 (2026-12-11; T043–T049): typecheck, lint, domain unit 613, api unit
72, DB integration 206 (the payout guards and the S1 entry), worker `collections-tick` and
`statement-close` 13, the money, admin-access, provider and guest-benefits API suites 69 (the B4
race included), `lint:rls`, and e2e on a fresh database: `brand-shell`, `earnings`,
`admin-collections`, `admin-payouts`, `provider-statement` and `provider-purchase`.

Found on the way: a build made before the e2e environment is loaded has no `/api` rewrite in the
portal, so every sign-in answers 404. Build after `source`-ing the e2e environment, as CI does.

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
