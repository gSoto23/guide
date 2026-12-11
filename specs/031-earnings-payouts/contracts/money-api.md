# Contracts: Earnings and payouts

Shapes live in `packages/contracts/src/money.ts` (zod). Amounts are integers in colones. Errors use
the API's problem format; "not found" is the same answer for an unknown id and a forbidden one.

## Host (workspace owners and admins: capability `earnings.manage`)

| Method and path | Body or query | Answer |
|---|---|---|
| `GET v1/workspaces/:workspaceId/earnings` | `?month=YYYY-MM` (default: this month) | `{ month, tiles: { generatedCrc, generatedCount, next: { payoutOn, amountCrc, rollsOver } \| null, paidThisYearCrc, paidThisYearCount }, rows: [{ purchaseId, earnedAt, property, business, purchaseCrc, shareCrc, status, payoutOn \| null, paidOn \| null }], unpaidCrc, details: { method, hint, changedAt } \| null }` |
| `GET v1/workspaces/:workspaceId/payout-details` | — | `{ method, hint, changedAt, changedBy } \| null` |
| `PUT v1/workspaces/:workspaceId/payout-details` | `{ method: "iban" \| "sinpe_movil", number, holderName, holderId }`; step-up within 10 minutes | `{ method, hint, changedAt }` (never the number) |

- Statuses: `waiting`, `scheduled`, `rolls_over`, `frozen`, `paid`, `undated`.
- Rows: the chosen month's purchases, newest first, at most 500.
- Errors: `step_up_required` (403), `invalid_iban`, `invalid_sinpe`, `invalid_holder` (422).

## Provider (business owner only; cashiers get 404)

| Method and path | Answer (changed) |
|---|---|
| `GET v1/provider/businesses/:businessId/statement` | the running month: purchases, credits by count, late purchases with `madeMonth`, totals; no `computed` flag |
| `GET v1/provider/businesses/:businessId/statement/months` | `{ statements: [{ month, status, purchasesCount, totalCrc, dueOn, paidOn, paidMethod, invoiceReference }] }`, newest first, at most 24 |

## Admin (staff, passkey sign-in within 12 hours; `step-up` = passkey within 10 minutes)

| Method and path | Body or query | Step-up | Answer |
|---|---|---|---|
| `GET v1/admin/collections` | `?month=YYYY-MM` (default: last closed) | no | `{ month, issuedOn, tiles, statements: [{ id, business, commissionCrc, creditsCrc, totalCrc, status, display, dueOn, paidOn, paidMethod, reminders, call, hasOwnerEmail }] }` |
| `POST v1/admin/statements/:id/payment` | `{ paidOn, method: "transfer" \| "sinpe_movil" }` | yes | the statement row |
| `DELETE v1/admin/statements/:id/payment` | — | yes | the statement row; 409 `payout_depends` |
| `POST v1/admin/statements/:id/call` | `{ note }` (≤ 300) | no | the statement row |
| `GET v1/admin/collections/export` | `?month=` | no | `text/csv` |
| `GET v1/admin/payouts` | — | no | `{ payoutOn, tiles, hosts: [{ workspaceId, name, hint \| null, purchases, amountCrc, status, waitingFor \| null, rollsTo \| null, detailsRequestedAt \| null }], pendingBatch \| null, batches: [...] }` |
| `POST v1/admin/payouts/request-details` | `{ workspaceId }` | no | `{ requestedAt }`; 409 `details_not_needed` unless the host is missing details; 429 `details_requested_recently` within 7 days |
| `POST v1/admin/payouts/export` | — | yes | `text/csv` of the pending batch (freezes one if none); 409 `no_ready_payouts` |
| `POST v1/admin/payouts/batches/:batchId/paid` | `{ paidOn, payoutIds: [...] }` | yes | the batch with each payout's status; 404 for an unknown batch; 409 `batch_not_pending`; 422 `invalid_payout_selection` (a payout of another batch) or `invalid_paid_on` (after today or before the batch) |

- `display` for statements: `due`, `overdue`, `call`, `paid`, `guidesk_pays`, `guidesk_paid`, `settled_zero`.
- Host statuses in A6: `ready`, `waiting`, `rolls_over`, `missing_details`.

## Role matrix (each row tested at the API)

| Caller | Host earnings and details | Provider statement | Admin collections and payouts |
|---|---|---|---|
| Workspace owner or admin | own workspace | 404 | 404 |
| Workspace invitado (agent) | 403 no-access | 404 | 404 |
| Other workspace's owner | 404 | 404 | 404 |
| Business owner access | 404 | own business | 404 |
| Business cashier access | 404 | 404 | 404 |
| Staff | 404 (A6 shows hints) | 404 | yes |
| Signed out | 401 | 401 | 401 |

## CSV columns

- **Accounting (A5)**: `business, month, invoice_reference, commission_crc, credits_crc, total_crc, status, due_on, paid_on, paid_method`.
- **Bank list (A6)**: `holder_name, holder_id, method, account, amount_crc, reference` where the
  reference is `GUIDESK-{payout_on}-{payout id prefix}`. Each row pays the payout details frozen
  with its payout (`payout.details_changed_at`): a payout whose host changed their details after
  the freeze, or whose workspace is gone, is left out of every download, counted as `leftOut` in
  the `payout.exported` record and shown in A6 with `detailsChanged: true` (review S2 of PR #97).
- Cells starting with `=`, `+`, `-` or `@` are prefixed with `'` (formula injection).
