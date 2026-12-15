# Quickstart: staff corrections and reversals (033b)

## Local checks

Fast gates (per the founder's lean validation): typecheck, lint, prettier, knip, the changed
areas' unit and integration tests, and the new e2e spec. CI runs the full suites.

```bash
pnpm typecheck && pnpm lint
cd apps/api && pnpm exec vitest run -c vitest.integration.config.ts test/integration/admin-staff-changes.test.ts test/integration/admin-access.test.ts test/integration/provider-statement.test.ts test/integration/guest-benefits.test.ts
cd apps/worker && pnpm exec vitest run -c vitest.integration.config.ts test/integration/statement-close.test.ts
E2E_SPECS="e2e/specs/admin-staff-changes.spec.ts e2e/specs/admin-audit.spec.ts" zsh <e2e runner>
```

## Scenarios

1. **Correction past the window** (US1). As staff with a passkey:
   - open a purchase older than 30 minutes in «Todas las compras»;
   - «Corregir monto» to a lower total, with a reason;
   - expect «Corregida», the change in «Cambios de Guidesk», the guest's points moved, one
     `purchase.corrected` admin log entry, and one email per owner in the test mailbox.
2. **Correction after a close** (US1). Close the purchase's month first. After the correction:
   - the next close has one `adjustment` line of note `correction` for the difference;
   - the closed statement is unchanged.
3. **Reversal before the credit** (US2). Redeem, then «Revertir canje» in «Canjes»:
   - the points come back;
   - Estado's running month no longer lists the redemption;
   - the month's close has no credit for it.
4. **Reversal after the credit** (US2). Redeem, close the month, then reverse:
   - the next close has one `reversal` line of the agreed cost;
   - Estado lists «Canje revertido por Guidesk»;
   - the guest's history shows «Canje revertido».
5. **Cancellation** (US3). Cancel a booking's purchase as staff:
   - the booking goes back to its earlier state;
   - the points and the host's share go to zero;
   - the next close takes the commission back.
6. **Refusals** (AC-SEC). Check that each of these is refused and changes nothing:
   - a business session on every route (not found);
   - a non-staff insert into either table (database);
   - a write without a fresh passkey (`step_up_required`);
   - a second reversal (`already_reversed`);
   - a stale `expectedTotalCrc` (`total_changed`);
   - the business's own correction after 30 minutes (`correction_closed`).

## Staging check (after merge and deploy)

Use only the demo network or the approved test house:

- staff correct one demo purchase and reverse one demo redemption;
- check A4, Estado (demo businesses are never billed, so no statement line), the guest's history
  and the admin log.

The passkey step-up stays with the founder.
