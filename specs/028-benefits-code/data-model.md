# Data model: Benefits code and points

Two migrations: a generated one for the tables and columns, and a custom one for row-level security,
functions, triggers, the seed and the backfill. They take the next free numbers after spec 027's
follow-ups (`0048`); see plan.md for the numbers at merge time. Applied migrations are never edited.

## Changed tables

### `zone` (spec 027)

| Column | Type | Rules |
|---|---|---|
| `code_prefix` | text not null | `^[A-Z]{2,3}$`, unique (`zone_code_prefix_uq`). Seeded `LF` for `la-fortuna` |

### `business` (spec 027)

- `zone_id` and `business_zone_status_idx` are dropped (research R1). The zone is the
  `zone_district` row for `district_code`.
- New index `business_district_status_idx (district_code, status)` for the guest list.
- `district_code` stays `char(5)`; the contract already requires it.

### `property` (unchanged columns)

- No new column. `district_code` (spec 026) gives the zone through `zone_district`.
- New index `property_district_idx (district_code) WHERE district_code IS NOT NULL`, for the
  `zone_district` trigger.

## New tables

### `zone_district` (network table, staff)

| Column | Type | Rules |
|---|---|---|
| `district_code` | char(5) PK | `^[0-9]{5}$`; a distrito belongs to at most one zone |
| `zone_id` | uuid not null | FK `zone` ON DELETE CASCADE; index `zone_district_zone_idx` |
| `created_at` | timestamptz not null | default `now()` |

- RLS enabled and forced: `zone_district_system` (`TO CURRENT_USER USING (true)`); `zone_district_staff_read`
  (`TO guidesk_app USING (app_is_staff())`). No write grant to `guidesk_app`; rows come from
  migrations until a zone admin page exists.
- Seed: the distritos the founder approves for La Fortuna (proposal: `21007`, plus `21008` and
  `20213` if approved; spec Assumptions).

### `benefit_code` (tenant table)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `workspace_id` | uuid not null | FK `workspace` ON DELETE CASCADE; must equal the stay's workspace (checked in `benefit_code_ensure`) |
| `stay_id` | uuid not null | FK `stay` ON DELETE CASCADE |
| `zone_id` | uuid not null | FK `zone` ON DELETE RESTRICT; the zone the code was made in |
| `code` | text not null | unique (`benefit_code_code_uq`); check `^[A-Z]{2,3}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$` |
| `extended_until` | date null | checkout + 1 … checkout + 30 days when written (trigger); clamped on read |
| `revoked_at` | timestamptz null | set once, never cleared (trigger) |
| `created_at` | timestamptz not null | default `now()` |

- Partial unique index `benefit_code_stay_live_uq (stay_id) WHERE revoked_at IS NULL`: one live code
  per stay. Index `benefit_code_workspace_idx (workspace_id)`.
- Validity (computed, research R3): from 00:00 on the check-in day to the end of
  `max(checkout_date, least(extended_until, checkout_date + 30))`, in the property's time zone; never
  valid once `revoked_at` is set.
- RLS enabled and forced:
  - `benefit_code_system` (`TO CURRENT_USER USING (true)`);
  - `benefit_code_member_read`: `TO guidesk_app USING (workspace_id = app_current_workspace_id())`
    (any member, like stays);
  - `benefit_code_manage_update`: `TO guidesk_app USING/WITH CHECK (workspace_id =
    app_current_workspace_id() AND app_current_workspace_role() IN ('owner','admin'))`;
  - `benefit_code_staff_read`: `TO guidesk_app USING (app_is_staff())`.
- Grants to `guidesk_app`: `SELECT`; `UPDATE (extended_until)`. No `INSERT` or `DELETE`.
- Trigger `benefit_code_guard` (BEFORE UPDATE): refuses changes to any column except
  `extended_until` and a first `revoked_at`; checks `extended_until` against the stay's checkout
  (`extension_out_of_range`). The `revoked_at` change is only allowed from `benefit_code_revoke`
  (runs as owner, `pg_trigger_depth() > 1`).

### `points_entry` (tenant table, append-only)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid not null | FK `workspace` ON DELETE CASCADE; equals the code's workspace (trigger) |
| `benefit_code_id` | uuid not null | FK `benefit_code` ON DELETE CASCADE; index with `created_at` |
| `points` | integer not null | `<> 0`; between −1,000,000 and 1,000,000 |
| `source` | text not null | `purchase` or `redemption`; `purchase` needs `points > 0`, `redemption` needs `points < 0` |
| `source_id` | uuid null | the purchase or redemption (spec 029 adds the foreign keys) |
| `created_at` | timestamptz not null | default `now()` |

- Trigger `points_entry_balance` (BEFORE INSERT): `SELECT … FROM benefit_code WHERE id = NEW.benefit_code_id
  FOR UPDATE`, then refuses when `coalesce(sum(points), 0) + NEW.points < 0` (`points_balance_negative`).
- Trigger `points_entry_append_only` (BEFORE UPDATE OR DELETE): refuses, except a DELETE inside the
  cascade from `benefit_code` (`pg_trigger_depth() > 1`).
- RLS enabled and forced: `_system`; `points_entry_staff_read` (`app_is_staff()`). No grants to
  `guidesk_app` in this spec; hosts do not read points. Guests read through the system handle.

### `missing_purchase_report` (tenant table)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid not null | FK `workspace` ON DELETE CASCADE |
| `benefit_code_id` | uuid not null | FK `benefit_code` ON DELETE CASCADE; index with `created_at` |
| `business_id` | uuid not null | FK `business` ON DELETE RESTRICT |
| `purchase_date` | date not null | checked in the API against the code's dates and today |
| `approx_amount_crc` | integer not null | 1 … 5,000,000 |
| `note` | text null | ≤ 500 characters |
| `status` | text not null | `pending` (default) or `reviewed` (spec 033) |
| `created_at` | timestamptz not null | default `now()` |

- Index `missing_purchase_report_status_idx (status, created_at)` for A4.
- RLS enabled and forced: `_system`; `missing_purchase_report_staff_read` (`app_is_staff()`). No grants
  to `guidesk_app`. Guests write through the system handle after the session check.

## Functions and triggers (custom migration)

| Name | Kind | What it does |
|---|---|---|
| `benefit_code_draw(prefix text)` | function, `VOLATILE` | 8 unbiased symbols from `uuid_send(gen_random_uuid())` bytes (research R5), returns `PREFIX-XXXX-XXXX` |
| `benefit_code_qualifies(stay_id uuid)` | function, `STABLE`, `SECURITY DEFINER` | status `active`, not `may_be_block`, `duplicate_of_id` null, checkout day ≥ today in the property's time zone, property distrito in `zone_district`; returns the zone id or null |
| `benefit_code_ensure(stay_id uuid)` | function, `SECURITY DEFINER`, `search_path` pinned | creates the live code when the stay qualifies and has none; retries on a `code` collision |
| `benefit_code_revoke(stay_id uuid)` | function, `SECURITY DEFINER` | sets `revoked_at` on the live code |
| `stay_benefit_code` | trigger AFTER INSERT OR UPDATE OF status, check_in_date, checkout_date, may_be_block, duplicate_of_id ON `stay` | revokes when the stay stops qualifying by status, block or duplicate; ensures otherwise |
| `property_benefit_codes` | trigger AFTER UPDATE OF district_code ON `property` | ensures for the property's qualifying stays |
| `zone_district_benefit_codes` | trigger AFTER INSERT ON `zone_district` | ensures for qualifying stays of properties in that distrito |

- A stay whose checkout passes simply stops qualifying for new codes; its code is not revoked (it
  expires by validity, and an extension may keep it valid).
- Backfill at the end of the custom migration: `SELECT benefit_code_ensure(id) FROM stay WHERE status
  = 'active'` (the function filters the rest).

## Domain (packages/domain/src/benefits/)

| Module | Exports |
|---|---|
| `code.ts` | `BENEFIT_CODE_ALPHABET`, `parseBenefitCode(input, knownPrefixes)` → `{ code } \| { error: "format" \| "unknown_prefix" }`, `formatBenefitCodeForSpeech(code)` |
| `validity.ts` | `benefitCodeValidity({ checkInDate, checkoutDate, extendedUntil, revokedAt, timeZone })` → `{ validFrom, endsAt, lastDay, state: "upcoming" \| "active" \| "expired" \| "revoked" }` (`endsAt` is the instant after `lastDay`; built as `validFrom, validUntil, validUntilDate` in the first draft); `maxExtensionDate(checkoutDate)` |
| `property-link.ts` | `stayForPropertyLink(stays, property, now)` (research R9) |
| `points.ts` | `pointsForPurchase(totalCrc)`, `POINTS_PER_COLONES = 1000` |
| `distance.ts` | `formatDistance(meters, locale)`; the distance is `distanceMeters` in `maps/links.ts` (shared with spec 026) |
| `hours.ts` | `isOpenNow(hours, timeZone, now)` |
| `limits.ts` | `MISSING_REPORTS_PER_DAY = 5`, `MISSING_REPORTS_PER_CODE = 20`, `MISSING_REPORT_MAX_CRC = 5_000_000`, `CODE_EXTENSION_DAYS = 30` |

## Retention and data classes

- Codes, points entries and reports go with their stay (cascade); stays follow today's retention.
- `docs/architecture/security.md` §3 gains "Benefits code: Confidential (a bearer token for
  discounts and points)", "points history" and "missing-purchase reports" with this retention.
