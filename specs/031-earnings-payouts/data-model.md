# Data model: Earnings and payouts

Amounts are integers in colones (`_crc`), summed as `bigint`. Times are `timestamptz`; months are
`YYYY-MM` text in the business's time zone.

## Tables

### `business_statement`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `business_id` | uuid FK → business (restrict) | |
| `month` | text | `^\d{4}-(0[1-9]\|1[0-2])$` |
| `purchases_count` | integer | live purchases of the month on the statement |
| `sales_crc` | bigint | their totals |
| `commission_crc` | bigint | sum of `purchase` and `adjustment` lines |
| `credits_crc` | bigint | sum of `credit` lines, as a positive number |
| `total_crc` | bigint | `commission_crc − credits_crc` (check) |
| `invoice_reference` | text | `SIM-YYYYMM-NNNNNN` while simulated |
| `status` | enum `statement_status` (`sent`, `overdue`, `paid`) | |
| `due_on` | date | the 10th of the next month |
| `issued_at` | timestamptz | |
| `paid_on` | date null | |
| `paid_method` | enum `statement_paid_method` (`transfer`, `sinpe_movil`, `none`) null | `none` only for a zero total |
| `paid_by` | uuid null → user | staff who marked it |
| `reminder_1_at`, `reminder_2_at` | timestamptz null | |
| `called_at`, `called_by`, `call_note` | timestamptz, uuid, text ≤ 300 | |

- `UNIQUE (business_id, month)`; index `(month, status)`.
- Checks: `paid` ⇔ `paid_on` and `paid_method` set; `total_crc = 0` ⇒ status `paid`.
- Sequence `statement_invoice_seq` for the simulated reference.

### `business_statement_line` (append-only)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `statement_id` | uuid FK → business_statement (restrict) | |
| `kind` | enum `statement_line_kind` (`purchase`, `adjustment`, `credit`) | |
| `purchase_id` | uuid null FK → purchase | set for `purchase` and `adjustment` |
| `redemption_id` | uuid null FK → redemption | set for `credit` |
| `amount_crc` | integer | positive for purchases and credits; an adjustment may be negative |
| `note` | enum `statement_line_note` null (`late`, `correction`) | adjustments only |
| `made_month` | text null | the month a late purchase was made |

- Checks: exactly one of `purchase_id`, `redemption_id` by kind; `UNIQUE (redemption_id)`;
  `UNIQUE (statement_id, purchase_id)`.
- Indexes: `(purchase_id)`, `(statement_id)`.

### `host_earning` (append-only)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid null FK → workspace (set null, E2) | |
| `purchase_id` | uuid FK → purchase (restrict) | |
| `property_id` | uuid null FK → property (set null) | |
| `business_id` | uuid FK → business (restrict) | |
| `amount_crc` | integer | a credit (> 0) or a correction (≠ 0) |
| `source` | enum `host_earning_source` (`purchase`, `correction`) | |
| `earned_at` | timestamptz | the purchase's device time |
| `created_at` | timestamptz | |

- `UNIQUE (purchase_id) WHERE source = 'purchase'`; indexes `(workspace_id, earned_at desc)`,
  `(purchase_id)`.

### `payout_batch`, `payout`, `payout_line`

| Table | Columns |
|---|---|
| `payout_batch` | `id`, `payout_on` date (the month's last business day), `created_by`, `created_at`, `status` (`pending`, `closed`), `export_count`, `last_exported_at` |
| `payout` | `id`, `batch_id` FK, `workspace_id` null FK (set null), `amount_crc` integer > 0, `status` enum `payout_status` (`pending`, `paid`, `released`), `details_hint` text, `details_changed_at` timestamptz null (the details' `changed_at` at the freeze; review S2), `paid_on` date null, `paid_by` null |
| `payout_line` | `payout_id` FK (cascade), `host_earning_id` FK UNIQUE, `amount_crc` |

- At most one `payout_batch` with status `pending` (partial unique index).
- `payout.amount_crc` equals the sum of its lines (checked by the service, tested).
- Triggers (audit B3): a `payout` moves only from `pending` to `paid` or `released`, a
  `payout_batch` only from `pending` to `closed`, and `payout_line` rows are never updated and are
  deleted only under a `released` payout. A payout's `details_hint` and `details_changed_at` never
  change (0060). A purge or a deleted staff account may still clear
  `workspace_id`, `paid_by` and `created_by`.

### `payout_details`

| Column | Type | Notes |
|---|---|---|
| `workspace_id` | uuid PK FK → workspace (cascade) | |
| `method` | enum `payout_method` (`iban`, `sinpe_movil`) | |
| `details_ciphertext` | bytea | vault envelope of `{ number, holderName, holderId }` |
| `data_key_id` | uuid FK → workspace data key | |
| `hint` | text | `IBAN ···· 1234`, `SINPE Móvil ···· 5634` |
| `changed_at` | timestamptz | |
| `changed_by` | uuid → user | |

## Row-level security and grants

| Table | Application role | Policies |
|---|---|---|
| `business_statement` | SELECT; UPDATE (status, paid_on, paid_method, paid_by, called_at, called_by, call_note) | business owner access of the business (not cashiers); staff |
| `business_statement_line` | SELECT | through the statement's business (owner); staff |
| `host_earning` | SELECT | workspace owners and admins; staff |
| `payout_batch`, `payout`, `payout_line` | SELECT, INSERT; UPDATE (status, paid_on, paid_by, export_count, last_exported_at); DELETE on `payout_line` | staff; `payout` also readable by the workspace's owners and admins |
| `payout_details` | SELECT, INSERT, UPDATE | workspace owners and admins; staff read through a view without the ciphertext |

- The worker role (close, ticks) owns statement inserts and status changes by the tick.
- `host_earning` rows come only from the trigger; the application role has no INSERT, UPDATE or
  DELETE on it, nor UPDATE or DELETE on `business_statement_line`.

## Trigger

`purchase_host_earning()` on `purchase`, AFTER INSERT OR UPDATE (D7):

1. No workspace → nothing.
2. Insert with `host_commission_crc > 0` → a `purchase` entry.
3. Update: target is 0 when the purchase is cancelled, else the new `host_commission_crc`; append a
   `correction` of `target − sum(entries of the purchase)` when non-zero.

## Derived values (domain)

- **Payable day**: `addBusinessDays(costaRicaDate(earned_at), 45)`.
- **Payout date**: `lastBusinessDayOfMonth(payable day)`.
- **Share status**: `paid` (in a paid payout) → `frozen` (in a pending payout) → `waiting` (a line of
  the purchase is on an unsettled statement, or the purchase has no line yet) → `undated` (missing
  holiday year) → `scheduled` (payout date) and, per host total at that payout, `rolls_over` (under
  ₡5,000).
- **Statement status for screens**: `overdue` + `reminder_2_at` + no call → «Llamar».
