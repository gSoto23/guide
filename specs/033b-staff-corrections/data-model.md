# Data Model: Staff corrections and reversals (033b)

One additive migration, `0065_staff_changes.sql`. Nothing is dropped. Two checks and one unique
index are replaced by wider ones with the same name.

## New: `purchase_staff_change` (append-only)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `purchase_id` | uuid NOT NULL | FK `purchase(id)` ON DELETE restrict; indexed with `changed_at` |
| `kind` | text NOT NULL | `'correction'` or `'cancellation'` |
| `total_before` | integer NOT NULL | the total staff saw; checked against the purchase by the trigger |
| `total_after` | integer | correction: 1 to 5 000 000 and ≠ `total_before`; cancellation: NULL |
| `reason` | text NOT NULL | 1 to 500 characters |
| `changed_by` | text | FK `user(id)` ON DELETE set null; equal to the session's user at insert |
| `changed_at` | timestamptz NOT NULL | default `now()`, set by the trigger |

Triggers:

- `purchase_staff_change_check` BEFORE INSERT (SECURITY DEFINER):
  - locks the purchase;
  - refuses: `not_found` (no purchase), `purchase_cancelled`, `total_changed` (`total_before` ≠
    the current total), `same_total` (correction to the same total);
  - sets `changed_at`.
- `purchase_staff_change_apply` AFTER INSERT (SECURITY DEFINER):
  - correction: `UPDATE purchase SET total_crc = total_after, corrected_at = now()`;
  - cancellation: `UPDATE purchase SET cancelled_at = now()`;
  - the purchase's own triggers do the rest.
- `purchase_staff_change_immutable` BEFORE UPDATE OR DELETE: refuses the application role.

RLS (forced):

- system policy for the owner;
- `staff_read` (SELECT, `app_is_staff()`);
- `staff_insert` (INSERT, `app_is_staff() AND changed_by = app_current_user_id()`).

Grants: `SELECT, INSERT` to `guidesk_app`.

## New: `redemption_reversal` (append-only)

| Column | Type | Rules |
|---|---|---|
| `redemption_id` | uuid PK | FK `redemption(id)` ON DELETE restrict; one reversal per redemption |
| `reason` | text NOT NULL | 1 to 500 characters |
| `reversed_by` | text | FK `user(id)` ON DELETE set null; the session's user at insert |
| `reversed_at` | timestamptz NOT NULL | default `now()`, set by the trigger |

Triggers:

- `redemption_reversal_stamp` BEFORE INSERT (SECURITY DEFINER): locks the redemption and sets
  `reversed_at`.
- `redemption_reversal_points` AFTER INSERT (SECURITY DEFINER): inserts
  `points_entry(workspace_id, benefit_code_id, points = redemption.points, source = 'reversal',
  redemption_id)` when the redemption still has a code and a workspace.
- `redemption_reversal_immutable` BEFORE UPDATE OR DELETE: refuses the application role.

RLS and grants: like `purchase_staff_change`, with `reversed_by = app_current_user_id()`.

## Changed: `points_entry` (spec 028, 029)

- `POINTS_SOURCES` += `'reversal'`.
- `points_entry_source_link` gains: `source = 'reversal' AND points > 0 AND redemption_id IS NOT
  NULL AND purchase_id IS NULL`.

## Changed: `business_statement_line` (spec 031)

- `kind` += `'reversal'`.
- The shape check gains: `reversal` → `redemption_id` set, `purchase_id` NULL, `note` NULL,
  `made_month` set, `amount_crc >= 0`.
- `business_statement_line_redemption_uq` becomes unique on (`redemption_id`, `kind`).
- A `reversal` line counts in the statement's `commission_crc`, like an adjustment.

## Domain and contracts

- `statementLines(month, purchases, redemptions, reversals)`:
  - `reversals` are `{ redemptionId, costCrc, madeMonth }`;
  - each becomes `{ kind: "reversal", redemptionId, amountCrc: costCrc, madeMonth }`, counted in
    `commissionCrc`.
- `statementSources`:
  - `redemptions` leaves out reversed ones;
  - `reversals` lists reversed redemptions with a credit line and no reversal line, reversed
    before the month's end.
- Admin actions: `purchase.corrected`, `purchase.cancelled`, `redemption.reversed`. Target kind:
  `redemption`.

## State

```text
purchase:   registered ──(business ≤30 min, or staff any time)──▶ corrected ──▶ corrected …
                 │                                                       │
                 └──────────────(business ≤30 min, or staff)──▶ cancelled ◀┘   (final)

redemption: registered ──(staff)──▶ reversed (final)
```
