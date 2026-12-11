# Research: Earnings and payouts

Decisions for spec 031. Each has the decision, why, and what else was considered.

## D1. One line rule for statements

- **Decision**: at close, for every purchase of the business made before the month's end, bill
  `current commission − already billed`, where the current commission is
  `guidesk_commission_crc + host_commission_crc` (zero once cancelled) and "already billed" is the
  sum of the purchase's earlier lines. A non-zero difference is a `purchase` line if the purchase is
  of the month being closed and has no line yet, otherwise an `adjustment` with a note (late: made
  in an earlier month; correction: already billed). Each redemption without a line becomes a
  `credit` line of its cost. Redemptions cannot be corrected today (spec 029), so they need no
  difference rule.
- **Why**: one rule covers new purchases, late offline purchases and corrections after a close
  (ADR-0012, Q11), and it keeps SC-002 true by construction: across statements, each purchase's lines
  add up to its current commission.
- **Alternatives**: separate passes for late purchases and corrections (more code, the same
  result); editing a sent statement (forbidden by ADR-0012).

## D2. No open statement during the month

- **Decision**: a statement row exists only once its month is closed (`sent`); the running month in
  P5 is the same line query run without inserting.
- **Why**: an open row would need updating on every purchase, which the append-only design avoids,
  and the preview is cheap.
- **Alternatives**: an `open` row with live totals (ADR-0012 lists `open`; dropped as unnecessary).

## D3. Close scheduling

- **Decision**: `statement-close-tick` runs hourly (`5 * * * *` UTC). For each business whose time
  zone's current time is at or after 02:00 on day 1 of a month and whose previous month has lines
  but no statement, it enqueues `statement-close` with the singleton key
  `statement-close:{businessId}:{YYYY-MM}`. The job takes the business row lock, inserts the
  statement with `ON CONFLICT (business_id, month) DO NOTHING RETURNING`, and stops if nothing came
  back. Retries with backoff (3), then the dead-letter path and an operations alert, as other jobs.
- **Why**: catches up a missed hour or day on its own; idempotent twice over (singleton key and the
  unique index); one business failing never blocks the others.
- **Alternatives**: one cron at 08:00 UTC on day 1 (misses businesses outside Costa Rica's offset
  and does not catch up).

## D4. Simulated invoicing adapter

- **Decision**: an `InvoicingAdapter` port in `packages/domain` (`issue(statement) → reference`) with
  one implementation, `SimulatedInvoicing`, giving `SIM-{YYYYMM}-{NNNNNN}` from a database sequence.
  Configuration `INVOICING_PROVIDER` defaults to `simulated`; the worker's config check refuses
  `simulated` when `APP_ENV` is `production`. Screens and emails say «Factura simulada».
- **Why**: ADR-0012 and OQ-01; the real adapter replaces it later without touching the ledger.
- **Alternatives**: no reference until OQ-01 (A5 and the email would need to change twice).

## D5. Payable computed, not stored

- **Decision**: `host_earning` stores the purchase time (`earned_at`, the purchase's device time).
  `packages/domain/src/money/payouts.ts` computes the payable day
  (`addBusinessDays(dateInCostaRica(earned_at), 45)`), the payout date (the last business day of the
  payable day's month) and the status (waiting for the business, scheduled, rolls over, paid) from
  the statement lines' status. A year without a holiday list makes the share «Fecha por confirmar»
  and not payable.
- **Why**: one holiday source; the trigger that credits a share never fails on a missing year,
  so a purchase is never refused for it (ADR-0012's loud failure stays, at payout time).
- **Alternatives**: a `payable_after` column filled by the trigger (needs the holiday list in SQL
  too, and fails purchases in a year without a list).

## D6. Holidays and business days

- **Decision**: `holidays-cr.ts` holds, per year, the dates of article 148 of the Código de Trabajo,
  mandatory and non-mandatory pay alike: 1 January, Holy Thursday, Good Friday, 11 April, 1 May,
  25 July, 2 August, 15 August, 31 August, 15 September, 1 December, 25 December. Since 2025 none
  moves to a Monday (the moving law, Ley 9875, covered 2020–2024).
  - 2026: 1 Jan, 2 Apr, 3 Apr, 11 Apr, 1 May, 25 Jul, 2 Aug, 15 Aug, 31 Aug, 15 Sep, 1 Dec, 25 Dec.
  - 2027: 1 Jan, 25 Mar, 26 Mar, 11 Apr, 1 May, 25 Jul, 2 Aug, 15 Aug, 31 Aug, 15 Sep, 1 Dec, 25 Dec.
  - Sources: the MTSS's 2027 calendar
    (https://www.mtss.go.cr/temas-laborales/feriados/feriados_calendario_2027.pdf), press lists for
    2026 (La Nación, El Financiero, KPMG Costa Rica, January 2026) and 2027 (Repretel, Alegra). The
    2027 list matches the consensus of these sources; the yearly task checks the MTSS's own list
    before adding a year.
  - `isBusinessDay`, `addBusinessDays` (throws `MissingHolidayYear`) and `lastBusinessDayOfMonth`.
    The collections tick logs an operations alert from 1 October while next year's list is missing.
- **Why**: counting every listed holiday never pays early; banks close on the national holidays.
- **Alternatives**: mandatory-pay holidays only (could pay a day early; to raise with the advisor).

## D7. The earnings trigger

- **Decision**: `purchase_host_earning`, an `AFTER INSERT OR UPDATE` trigger on `purchase`, copied
  from `purchase_points`: on insert with a workspace and `host_commission_crc > 0`, it appends a
  `purchase` entry with the property (`benefit_code.stay_id → stay.property_id`) and the business;
  on a cancellation or a total change, it appends a `correction` of `target − sum(entries)`.
  `SECURITY DEFINER`, `search_path` pinned, revoked from `PUBLIC`. A backfill in `0058` credits the
  live purchases that exist before the migration (staging test data).
- **Why**: every path that writes a purchase (the panel, «Vinieron: registrar») gets the entry in the
  same transaction; the pattern is already reviewed.

## D8. Statement status and settlement

- **Decision**: `sent` → `overdue` (positive totals, from the 11th) → `paid`. A zero total is
  inserted as `paid` with method `none`. A negative total stays `sent` («Guidesk le paga») until
  staff record Guidesk's payment, which sets `paid`. "Settled" means `paid`. The undo of a payment
  mark is refused when any `payout_line` of a pending or paid payout covers a purchase with a line
  on that statement.
- **Why**: one status column covers A5, P5 and the payable rule.

## D9. Payout batches

- **Decision**: A6 computes the month's payout live. «Exportar lista para el banco» (step-up) runs
  under a transaction-scoped advisory lock: it reads the ready hosts, inserts `payout_batch`, one
  `payout` per host (amount, the details hint at that moment) and one `payout_line` per share
  (`UNIQUE (host_earning_id)`), then returns the CSV. If a pending batch exists, the export returns
  that batch again instead of freezing a new one. «Marcar como pagados» (step-up, the confirmed list)
  sets the checked payouts `paid` and the rest `released`, deleting the released payouts' lines so
  their shares are payable again. The lines are links, not ledger entries, so deleting them keeps
  the ledger append-only.
- **Why**: exporting is the moment the money leaves; freezing then prevents paying a share twice.
- **Alternatives**: a `payout_id` column on `host_earning` (updates the ledger).

## D10. Payout details storage

- **Decision**: `payout_details` (one row per workspace): `method` (`iban`, `sinpe_movil`), one
  `details_ciphertext` holding the JSON of number, holder name and ID, `data_key_id`, `hint`
  (`IBAN ···· 1234` or `SINPE Móvil ···· 5634`), `changed_at`, `changed_by`. The vault AAD binds the
  workspace, the table, the column and the workspace id as the row id. IBAN: `CR`, 22 characters,
  ISO 7064 mod 97-10 check. SINPE Móvil: 8 digits starting with 5, 6, 7 or 8.
- **Why**: one decryption per export row; the hint is all any screen needs.

## D11. Emails and recipients

- **Decision**: React Email templates in `packages/emails/src/network/`. Business emails go to the
  active `owner` accesses, in the matching user's preferred language (Spanish when no user). Host
  emails go to the workspace's owner members in their preferred language. All through the outbox
  after commit, except the worker's statement and reminder emails: those jobs queue their email
  jobs in their own transaction (`sqlExecutor`), so a crash leaves neither the statement nor its
  emails, and the next run sends both (review S3 of PR #97). The statement email shows the count,
  sales, total and due date only.
- **Why**: the founder's decision that amounts owed are the owner's only; the existing outbox
  retries and keeps sends out of transactions.

## D12. Collections tick

- **Decision**: `collections-tick` runs hourly (`15 * * * *` UTC). In Costa Rica time: from day 11,
  `UPDATE … SET status = 'overdue', reminder_1_at = now() WHERE status = 'sent' AND total_crc > 0
  AND due_on < today AND reminder_1_at IS NULL RETURNING`, then emails; from day 15 the same with
  `reminder_2_at`. Each statement gets each reminder once. «Llamar» is derived: overdue with
  `reminder_2_at` set and no call recorded.
- **Why**: idempotent by the columns; no extra queue per reminder.

## D13. Staff writes

- **Decision**: every A5 and A6 write goes through `AdminLogService` with before and after. Marking
  paid, undoing, the bank export and «Marcar como pagados» use `AdminStepUp` (passkey within 10
  minutes, SEC-27). Recording a call, «Pedir datos» and the accounting export need the staff session
  only and are logged.

## D14. Running month and the 029 code it replaces

- **Decision**: `apps/api/src/money/statement-lines.ts` holds the line query; the worker's close and
  the provider's running month both call it (the worker imports the SQL from `packages/db` so both
  apps share it). 029's months query and the `computed` flag on the contract are deleted; P5's
  history reads `business_statement`.
- **Why**: one computation for the preview and the close, so what the owner sees is what gets
  billed.
