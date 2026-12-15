# Quickstart: Demo network data and a complete test house (031b, D1)

## Local

```bash
pnpm --filter @guidesk/api exec vitest run -c vitest.integration.config.ts test/integration/demo-seed.test.ts test/integration/demo-exclusions.test.ts
```

```bash
pnpm --filter @guidesk/worker exec vitest run -c vitest.integration.config.ts test/integration/demo-jobs.test.ts
```

Expected: the seed makes the network once, the history per workspace, and every exclusion test
passes with demo and real data side by side.

## Staging checks (after merge and deploy)

Run by the coordinator in the admin portal, with the founder's account. Expect the passkey at the
admin door, and a step-up when «Crear» in «Cuenta de demostración» makes the workspace, since that
writes access.

1. «Cuentas» → make a demo workspace for the founder's account. Expected: it finishes within 10
   seconds and lists three houses.
2. Wait about two minutes for the photos. Open each demo house's guest link (current stay).
   Expected: covers, block covers, image items, extras photos; the Benefits card shows a `DEM-`
   code; the list shows six demo businesses in every radius; «Reservar por WhatsApp» is disabled
   with the «Demo» note.
3. A real house's current stay on staging. Expected: no demo business in any radius.
4. The demo workspace's «Ganancias». Expected: waiting, scheduled, rolling over and paid, and one
   paid payout.
5. Analítica, 90 days. Expected: «Red de comercios» numbers.
6. The provider panel, a demo business. Expected: purchases with «DEMO» invoice photos, bookings
   in several states, statements paid, sent and overdue.
7. Admin «Cobros» and «Pagos». Expected: totals without demo; «Incluir demo» shows demo rows
   labelled «Demo».
8. «Casa Demo Completa». Expected: pin, cover, Wi-Fi, keybox, the shared block published in es and en,
   a current stay link that shows the keybox code, answered and unanswered questions. The portal
   copies no ended stay's link, so the ended view is checked by `demo-seed.test.ts` (research R10).
9. Make a second demo workspace. Expected: still six demo businesses.

## Paid evals

None: D1 touches no eval trigger path (research R12).
