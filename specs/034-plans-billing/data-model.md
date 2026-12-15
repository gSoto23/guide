# Data Model: Plans per property (034a)

Migration `0066_plans_per_property.sql`.

## property

| Column | Type | Rules |
|---|---|---|
| `plan` | text, not null, default `free` | `free`, `pro` or `business` (check). Writable by system code only; a host session may insert on Free or on the account's `extra_property_plan` (trigger `property_plan_guard`). |

Index `property_workspace_plan_idx (workspace_id, plan) WHERE status = 'active'` for the mix and the
Free count.

Trigger `property_free_limit` (constraint trigger, deferrable, initially deferred: checked at
commit; after insert or update of `plan`, `status`, for rows a host request (`guidesk_app`) leaves
`active` and `free`): locks the account row and raises `free_limit_reached` when the account has
more than 2 active Free houses. System code checks the same count under the lock in code.

## workspace

| Column | Change |
|---|---|
| `pro_price_cents` | added: integer, null = list price (500); check 0 to 100 000 |
| `business_price_cents` | added: integer, null = list price (1 000); check 0 to 100 000 |
| `extra_property_plan` | added: text, null = no extra houses; check `pro` or `business` |
| `ai_reply_monthly_limit` | kept: the custom monthly reply cap |
| `plan_note`, `plan_changed_at` | kept: the last staff note and change time (the optimistic check) |
| `plan`, `seat_limit`, `property_limit` | dropped, after the backfill |

## Backfill (in the migration, before the drop)

1. `property.plan` = the account's `plan`; demo accounts' houses = `pro`.
2. In each Free account with more than 2 active houses, every active house after the 2 oldest
   (`created_at`, then `id`) = `pro`.
3. `extra_property_plan` = `pro` for Pro accounts, Free accounts with `property_limit` above 2 and
   demo accounts; `business` for Business accounts.
4. One `admin_action` row (`account.plan_changed`, system actor, note «Planes por propiedad (spec
   034)») for each account from step 2.

## Admin log and security event

- `account.plan_changed`: `before` and `after` hold `{ plans: { [propertyId]: plan }` (the houses
  whose plan changed), `aiReplies`, `proPriceCents`, `businessPriceCents`, `extraPropertyPlan` }`,
  and `after.note`.
- `workspace.plan_changed` metadata: `{ free, pro, business, aiReplies, extra }` as counts and plan
  names only (no names, no prices).

## Unchanged

`ai_top_up`, `plan_usage_notice`, `chat_usage_daily` (the month's replies stay summed per account),
`network_setting` (the AI-help cap).
