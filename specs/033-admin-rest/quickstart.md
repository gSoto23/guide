# Quickstart: Admin, the rest (033)

Validation scenarios for A1, A4 and «Levantar pausa». Contracts: [admin-audit-api.md](./contracts/admin-audit-api.md).
Data: [data-model.md](./data-model.md).

## Prerequisites

- The repo's docker-compose test database and mailbox (never the founder's Postgres).
- `pnpm install`, migrations applied by the test setup (`0064_admin_audit.sql`).
- A staff test account from the e2e fixtures (passkey sign-in, as the other admin e2e specs do).

## Automated checks

```bash
pnpm --filter @guidesk/domain test
pnpm --filter @guidesk/api test -- admin-summary heavy-use admin-audit purchases-audit admin-audit-rls
pnpm --filter @guidesk/worker test -- retention money-emails
pnpm --filter @guidesk/portal test
E2E_SPECS="e2e/specs/admin-summary.spec.ts e2e/specs/admin-audit.spec.ts" zsh <e2e runner>
```

## Scenarios

1. **Heavy use** (US2): register six purchases with one code in a day at two businesses, two of
   them at one business four minutes apart. Expect one `heavy_day` and one `heavy_same_business`
   warning, and nothing more after a seventh purchase. Cancel one purchase and register another:
   still one warning per pattern.
2. **Warning review** (US2): mark the `heavy_day` warning reviewed with a note. It leaves the open
   list; the reviewed filter shows the note, the reviewer and the time; the admin log has one
   `warning.reviewed`. Updating it again by SQL as `guidesk_app` with staff set changes 0 rows.
3. **Pause lift** (US2): pause a business (two pauses in 7 days, as spec 029's test does). Its
   warning shows «Levantar pausa». Without a recent passkey the call is refused; with one, the next
   validation works and `business.pause_lifted` is logged.
4. **Invoices** (US3): register one purchase at the business, one 900 m away with 30 m accuracy,
   and one queued with a device time 3 hours before arrival. The list shows the away and late ones
   first, «Lejos del comercio (870 m)» and «Hecha … · Llegó …». «Factura correcta» on the first;
   «Pedir aclaración» on the second sends one email per active owner (check the test mailbox) and
   shows «Aclaración pedida».
5. **Reports** (US4): send two reports from a guest; mark one reviewed. It moves to «Revisados» with
   the note, who and when; the guest's points page is unchanged and never shows the note.
6. **A1** (US1): with the seed above plus an overdue statement and a demo business with purchases,
   `/es/admin` shows the tiles, the five pending lines with their counts, the top four businesses and
   «Otros N comercios», and the split. «Incluir demostración» adds the demo purchases.
7. **All purchases** (US5): filter by month, business and a typed code; open a purchase.
8. **Frame** (US6): at 390 px the bar shows Resumen, Comercios, Compras and «Más»; «Más» lists the
   other four and closes with Escape.
9. **Access** (AC-SEC-001): a host session calling `GET /v1/admin/summary` gets 404.
10. **Accessibility**: axe on `/es/admin`, each A4 tab and the invoice detail at 390 and 1280 px.
