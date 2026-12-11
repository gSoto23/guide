# Money operations runbook

**Status:** 2026-12-10, spec 031. What staff and operations do by hand for statements, collections
and host payouts. The rules behind it are in
[ADR-0012](../architecture/adr/0012-commission-ledger-and-statements.md),
[security.md SEC-26 and SEC-27](../architecture/security.md) and
[spec 031 research](../../specs/031-earnings-payouts/research.md).

> **This repository is public.** Never write account IDs, connection strings, secret values, real
> business names, bank details or personal email addresses in it, nor paste query results or
> export rows that contain them.

> **Before real businesses use it.** The accounting advisor has not yet reviewed the statement,
> collection and payout flow, and statements carry a simulated invoice reference (`SIM-…`). No real
> business gets a statement, a reminder or a payout from it until the advisor has reviewed and
> approved the flow and OQ-01 settles the invoicing provider (spec 031, «Before real businesses
> use it»).

## 1. The yearly holiday list (every October)

A host's share becomes payable 45 Costa Rica business days after the purchase, and its payout date
is the last business day of that month. Both need the year's national holidays, which live in
`packages/domain/src/money/holidays-cr.ts` (research D6).

1. In October, look up the MTSS's holiday calendar for the next year (mtss.go.cr, «Feriados»).
   List every day of article 148 of the Código de Trabajo, mandatory and non-mandatory pay alike.
2. Add the year to `HOLIDAYS_CR`, sorted, as `YYYY-MM-DD` strings, with the source in the comment.
3. Add a test in `packages/domain/test/money/business-days.test.ts` for one holiday of the new year,
   and open a PR (`chore(money): add the YYYY holidays`).

While next year's list is missing:

- From 1 October, the hourly `collections-tick` job records a failure with the reason
  `holidays_missing`, and once a day, at 08:00 Costa Rica time, it raises the
  `money_holidays_missing` alert (Sentry, and an `[alert]` line on stderr) with the missing year.
- A share whose 45 business days reach into a year without a list shows «Fecha por confirmar» in
  H12 and is not payable. Nothing is paid early, and no purchase is refused.

## 2. Month close

The `statement-close-tick` job runs every hour (minute 5, UTC). From 02:00 on day 1, in each
business's time zone, it queues one close per business with something to bill, with the key
`statement-close:{businessId}:{YYYY-MM}`. A close writes the statement and its lines, and queues
the emails to the business's active owners, in one transaction: a crash leaves neither, and the
retry sends both.

- **A failed close** retries 3 times, about 1, 2 and 4 minutes apart. The next hour's tick queues
  it again, and a close that already wrote its statement changes nothing, so fixing the cause is
  enough.
- **A close or a money tick that fails its last retry** goes to the `money.dead-letter` queue. The
  worker turns each one into a `money_job_failed` alert with the job id, the business id and the
  month (FR-010); look up the job in pg-boss for the error.
- **A sent statement never changes.** A late purchase or a correction becomes a line on the next
  month's statement.
- **Undo a payment marked by mistake** in A5 («Deshacer pago»). The API refuses it once a pending
  or paid payout covers a purchase on that statement.

## 3. Collections (A5)

From day 11, the hourly `collections-tick` marks unpaid positive statements overdue and emails the
owners on the 11th and the 15th (once each). After the second reminder, A5 shows «Llamar». Staff
record calls and payments in A5; marking a payment needs a passkey step-up within the last 10
minutes. A negative statement means Guidesk owes the shop: staff pay it outside Guidesk and record
the payment in A5 (decision E3). Guidesk stores no bank details for businesses.

## 4. Host payouts (A6), each month

On or before the payout date (the last business day of the month):

1. Open «Pagos a hosts». Hosts marked «Faltan datos» can be asked once a week with «Pedir
   datos»; their total waits for the next payout.
2. «Exportar lista para el banco» (passkey step-up) freezes the ready payouts into a batch and
   downloads the CSV with each holder's name, ID, method, full account number, amount and reference
   (`GUIDESK-{payout date}-{8 characters}`). The export writes `payout.exported` to the admin audit
   log. Downloading it again returns the same batch.
3. Upload the CSV to the bank, or type the transfers, using the reference as the transfer's
   description. **Then delete the file**: it holds restricted data (SEC-26) and must not be kept,
   emailed or shared.
4. «Marcar como pagados» (passkey step-up): leave checked only the transfers that left the bank and
   set the day they left. Unchecked payouts are released, and their shares return to the next
   payout. The hosts get an email, and `payout.paid` goes to the admin audit log.

Only one batch can be pending. A new export waits until the pending batch is marked paid.

## 5. Payout details

Owners and admins add or change their payout details in H12 after a step-up; each change writes the
`payout_details.changed` security event and emails the workspace's owners. Screens show only the
hint (`IBAN ···· 4066`, `SINPE Móvil ···· 5634`). The full details are decrypted only by the bank
export (`apps/api/src/admin/bank-list.ts`, the one file of the admin module allowed to import
`@guidesk/vault/decrypt`). Never ask a host for bank details by email or chat: send «Pedir datos»
instead, which links to H12.

Deleting a workspace or an account with unpaid earnings forfeits them (decision E2): H14 and the
account settings warn about it, and the ledger keeps the entries.
