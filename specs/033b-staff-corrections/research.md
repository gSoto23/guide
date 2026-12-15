# Research: Staff corrections and reversals (033b)

## R1. How staff change a purchase past the window

**Decision**: Staff insert a row into a new append-only table, `purchase_staff_change` (purchase,
kind, total before, total after, reason, staff member, time). A `BEFORE INSERT` trigger, `SECURITY
DEFINER`:

1. locks the purchase;
2. refuses a cancelled purchase (`purchase_cancelled`);
3. refuses when the purchase's total is not the `total_before` staff sent (`total_changed`);
4. for a correction, refuses a `total_after` equal to the total (`same_total`);
5. stamps the time.

An `AFTER INSERT` trigger, also `SECURITY DEFINER`, then updates the purchase: for a correction
`total_crc` and `corrected_at = now()`; for a cancellation `cancelled_at = now()`. The update runs
as the function owner, so `purchase_guard` takes its non-application branch and skips the 30-minute
window. The guard is not edited. The purchase's `AFTER UPDATE` triggers then run as for a
business's change:

- `purchase_points` moves the points and records any shortfall;
- `purchase_host_earning` appends the host's difference;
- `booking_purchase_tie` restores a booking on cancellation.

**Rationale**:

- The application role keeps exactly its spec 029 rights, so AC-SEC-006 holds by construction.
- Staff need only `INSERT` on one table, checked by `app_is_staff()` and by `changed_by` being the
  session's user.
- The row is the durable who, why, before and after; the admin log entry is written beside it.
- No second money path: the same triggers as a business's correction.

**Alternatives considered**:

- A staff `UPDATE` policy on `purchase` with an `app_is_staff()` exception in the guard's window.
  Rejected: a staff member signed in to the provider panel would pass the window there too, and the
  reason would live only in the admin log.
- A `SECURITY DEFINER` function the API calls. Rejected: works, but a table with a policy matches
  033a's pattern (reviews are rows staff insert), and the row is needed anyway for the detail's
  history.

## R2. Concurrency and the amount staff saw

**Decision**: The request carries `expectedTotalCrc`, stored as `total_before`. The trigger compares
it with the locked purchase's total and refuses `total_changed` when they differ; the API answers
409 with the current total and the portal reloads the detail. A business's correction in its
window and a staff change serialize on the purchase's row lock.

**Rationale**: Staff decide the new total by looking at the photo and the amount; a change made in
between (by the business or another staff member) must not be overwritten silently.

## R3. The statement for a reversed redemption

**Decision**:

- A redemption reversed before any statement credited it is left out of `statementSources` and
  never gets a line.
- A redemption with a credit line and a reversal, but no `reversal` line yet, goes on the next
  statement as a line of kind `reversal`, with the redemption, its agreed cost as a positive amount,
  and the month it was redeemed. The line counts in the statement's `commission_crc`, as
  adjustments do, so the total goes up by the credit given back.
- The redemption's unique line index becomes unique on (redemption, kind): one credit and one
  reversal at most.
- The close tick also queues a business that has such a pending reversal. Spec 031's demo rule
  holds: demo businesses are never billed.

**Rationale**: `credits_crc >= 0` and `total = commission - credits` stay true, and closed
statements stay append-only. A separate kind keeps `adjustment` meaning "a purchase's difference",
which every reader of `purchase_id` relies on.

**Alternatives considered**:

- A negative credit line. Rejected: breaks the check, and the shop's credits total would shrink
  for a month it was not issued in.
- An `adjustment` with `note = 'reversal'` and a redemption. Rejected: the line's shape check and
  every reader would need a purchase-or-redemption branch.

## R4. The guest's points on a reversal

**Decision**:

- A new points source, `reversal`: positive, linked to the redemption, without a purchase.
- The `AFTER INSERT` trigger on `redemption_reversal` writes it with the redemption's points.
- `redemption_reversal.redemption_id` is the primary key, so a second reversal fails with a
  unique violation, which the API answers as `already_reversed`.
- A redemption whose code was deleted (null code) gets no entry.

## R5. Estado (P5)

**Decision**: `ProviderStatement` gains `reversals: { redemptionId, createdAt, points, madeMonth }[]`.

- The running month shows the reversal lines the draft would add.
- A closed month shows its `reversal` lines.
- Both render «Canje revertido por Guidesk · N puntos · canjeado en <mes>», with no amount, like
  redemptions today.
- A reversed redemption not yet credited is simply absent.

## R6. The guest's history

**Decision**: The points entry's `kind` gains `reversal`. The API already names the business
through the redemption. The guide shows «Canje revertido» / "Redemption reversed" with the shop
and «+N puntos».

## R7. Where staff act

**Decision**:

- The A4 purchase detail (shared by «Facturas por revisar» and «Todas las compras») gets:
  - «Corregir monto» and «Anular compra» while the purchase is live, each in a modal;
  - a «Cambios de Guidesk» list.
- «Todas las compras» gets a «Compras · Canjes» segmented switch (`?kind=redemptions`). «Canjes»
  reuses the month, business and code filters and the master-detail layout. A redemption detail
  shows its items and «Revertir canje».
- The correction dialog previews the new commission (the purchase's stored rates) and the guest's
  points for the purchase (`floor(total / 1000)`), from fields the detail already carries plus the
  rates.

**Rationale**: It is the founder's recommended answer (Q2) and avoids a fifth tab on phones.

## R8. Emails

**Decision**:

- Three notices in `packages/emails/src/network/staff-change.ts`:
  - `network.purchase_corrected` (old and new amount);
  - `network.purchase_cancelled` (the amount);
  - `network.redemption_reversed` (the items and the points).
- Each also carries the business name, the date, the masked code, the reason and the contact
  address.
- Recipients come from `businessOwnerAddresses` (033a), as for «Pedir aclaración».
- Queued in `afterCommit`, so a failed change sends nothing.

## R9. Admin log

**Decision**: New actions `purchase.corrected`, `purchase.cancelled` and `redemption.reversed`, and
the target kind `redemption`. Before and after hold the totals (or the redemption's points and
state) and the reason.

## R10. Step-up

**Decision**: The three writes use `@AdminStepUp()` (passkey within 10 minutes), like «Levantar
pausa». The portal's `useAdminWrite` already asks for the passkey and retries. The admin access
test's `STEP_UP_ROUTES` lists the three new routes.

## R11. Paid evals

No prompt, tool or agent path changes, so no eval run is needed; CI runs whatever it triggers.
