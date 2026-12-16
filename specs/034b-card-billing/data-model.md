# Data model: card billing for plans (034b)

Migration `0067_card_billing.sql`. It adds tables, columns, functions and triggers, and drops no
data. Every table has forced row-level security. Amounts are integer USD cents. `month` is
`YYYY-MM`, and days are Costa Rica days.

## plan_card

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | created by the application; the vault's AAD binds it |
| `workspace_id` | uuid, FK cascade | |
| `provider` | text | `simulated` or `tilopay` |
| `token_ciphertext` | bytea, null | restricted: the token and the email it was saved with; null once deleted at the gateway |
| `data_key_id` | uuid, null, FK | |
| `brand` | text, 1 to 20 | |
| `last4` | char(4) | digits only |
| `expires_month` | char(7), null | when the gateway gives it |
| `added_by` | text, FK set null | |
| `created_at`, `removed_at` | timestamptz | `removed_at` null = the card on file |
| `removed_reason` | text, null | `replaced`, `removed`, `ownership`, `deleted` |

- Unique on `workspace_id` where `removed_at` is null: one card on file.
- Check: a card on file holds a token; the token and its key are both set or both null.
- `guidesk_app`: `SELECT` on every column except `token_ciphertext` and `data_key_id`; owners and
  admins of the workspace.

## card_save

`id`, `workspace_id` (cascade), `user_id` (cascade), `provider`, `status`
(`open`, `saved`, `failed`), `created_at`, `expires_at` (30 minutes), `finished_at`. System only.
Rows older than 90 days go with the daily retention job.

## property_plan_change

| Column | Type | Notes |
|---|---|---|
| `property_id` | uuid | no foreign key (research R5) |
| `workspace_id` | uuid, FK cascade | |
| `day` | date | |
| `plan` | text | the plan at the end of the day, or when the house stopped being active |
| `active_after` | boolean | whether it was active at the end of the day |

Primary key (`property_id`, `day`); index (`workspace_id`, `day`). Written by triggers only:

- `property` insert, and update of `plan` or `status`, when the house is or was active.
- `workspace` update of `status`: every active house, `active_after` false on deletion and true on
  restore.

Backfill: every active house of an active account, on the migration's day. Owners and admins may
read it (the month's estimate).

## workspace_price_change

`workspace_id` (cascade), `effective_on` date, `pro_cents` and `business_cents` (null = the list
price). Primary key (`workspace_id`, `effective_on`). A trigger on the two price columns writes the
row for the next day; on insert, for the same day. Backfill: accounts with volume prices.

## plan_charge

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid, null, FK set null | |
| `month` | char(7) | unique with `workspace_id` |
| `currency` | char(3) | `USD` |
| `total_cents` | integer > 0 | the sum of its lines |
| `status` | text | `scheduled`, `sent`, `declined`, `failed`, `paid`, `waived` |
| `first_attempt_on` | date, null | |
| `next_attempt_on` | date, null | set in `scheduled` and `declined` |
| `failed_on`, `resolved_on` | date, null | the days not billed run from the first to the day before the second |
| `paid_at` | timestamptz, null | set only with `paid` |
| `receipt_reference` | text, null, unique | set only with `paid` |
| `card_brand`, `card_last4` | text, null | the card that paid, for the receipt |
| `waived_by`, `waived_note` | text, null | set only with `waived` |
| `created_at`, `updated_at` | timestamptz | |

Index on (`status`, `next_attempt_on`) for open charges; index on charges that failed and are
not resolved, by workspace (the reply cap).

## plan_charge_line

`charge_id` (cascade), `property_id` uuid, `property_name` text (cleared when the account is purged),
`plan`, `price_cents`, `days` 1 to 31, `amount_cents` ≥ 0. Primary key (`charge_id`, `property_id`,
`plan`, `price_cents`). Free days have a price and an amount of 0.

**Rounding**: a house's amount is the sum over its lines of price × days, divided by the month's
days and rounded half up once per house. Its lines share that amount by the largest remainder, so
each is within a cent of its own value, and lines, houses and the total agree (FR-012, SC-004).

## plan_charge_attempt

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `charge_id` | uuid, FK cascade | |
| `number` | integer | unique with `charge_id` |
| `cause` | text | `scheduled`, `retry`, `new_card`, `staff` |
| `order_number` | text, unique | `GD-202603-<12 characters of the charge>-1`; null when there was no card to charge |
| `card_id` | uuid, null, FK set null | |
| `result` | text, null | null = waiting; `paid`, `declined`, `no_card` |
| `decline_code` | text, null | at most 20 characters |
| `gateway_reference` | text, null | |
| `previous_status`, `previous_next_on` | text, date | where a declined extra try returns to |
| `sent_at`, `checked_at`, `confirmed_at` | timestamptz | |

Unique on `charge_id` where `result` is null: one attempt waits at a time. `guidesk_app` reads
`id`, `charge_id`, `number`, `cause`, `result`, `sent_at` and `confirmed_at`, never an order number, a
card or a gateway's code.

## simulated_gateway_order

`order_number` PK, `amount_cents`, `currency`, `outcome` (`paid`, `declined`), `answers_at` (until
then it does not answer), `created_at`. The simulated gateway's own memory (research R3). System only.

## Columns on existing tables

- `network_setting.billing_first_month` char(7) null; `billing_set_at` timestamptz null.
- `workspace.billing_notice_month` char(7) null: the first month its owner was last told about.

`guidesk_app` may update the two `network_setting` columns, as it does the other staff settings; the
API's admin guard and step-up come first.

## Functions and triggers

- `owner_set_property_plan(workspace, property, plan)`: `SECURITY DEFINER`, granted to
  `guidesk_app`. Raises `GD403` (not the owner), `GD404` (no active house), `GD402` (no card),
  `GD409` (a third Free house). Returns the earlier plan. Writes the security event.
- `property_plan_guard`: also allows the owner with a card on file to insert a Pro or Business house.
- `plan_card_owner_changed` on `membership`: removes the card when a member becomes owner.
- `purge_due_workspaces()` and `purge_account()`: skip accounts whose card token is still held.

## Retention

| Data | Kept |
|---|---|
| A card's token | Until the gateway deletes it (at replace, removal, ownership change or purge) |
| The saved card's brand and last four digits | With the account |
| Days and prices | With the account |
| Charges, lines and attempts | After the account, without its ID or house names. A paid charge keeps the brand and last four digits of the card that paid, and a waived one keeps the staff's note |
| Card-save tries | 90 days |
