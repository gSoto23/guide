# Data model: Benefits code and points

Two migrations: a generated one for the tables and columns, and a custom one for row-level security,
functions, triggers, the seed and the backfill. They take the next free numbers after spec 027's
follow-ups (`0048`); see plan.md for the numbers at merge time. Applied migrations are never edited.

## Changed tables

### `zone` (spec 027)

| Column | Type | Rules |
|---|---|---|
| `code_prefix` | text not null | `^[A-Z]{2,3}$` and not an ISO 3166-1 code, reserved or retired code included (`zone_code_prefix_valid`), so a zone prefix never reads as a country; unique (`zone_code_prefix_uq`) |
| `center_latitude`, `center_longitude` | double precision not null | −90…90 and −180…180 (`zone_center_valid`) |
| `radius_km` | double precision not null | above 0 and at most 200 (`zone_radius_valid`) |

- Seed (FR-007): `la-fortuna` gets `LF`, center 10.47089, −84.64535 (the central park by the
  church), radius 10 km. Spec 027 seeded only this zone; the migration stops if another zone exists,
  since its circle cannot be guessed.
- RLS: a new policy `zone_member_read` lets workspace members read zones (the host's property page
  shows the zone's name). Staff keep their 027 access. No write grant to `guidesk_app`.

### `property` (spec 002)

| Column | Type | Rules |
|---|---|---|
| `zone_id` | uuid null | FK `zone` ON DELETE SET NULL; partial index `property_zone_idx`. Written only by the `located_zone` trigger (research R16) |

- The pin (`latitude`, `longitude`) stays nullable in the table: houses saved before this spec keep
  working without one (FR-008a). The API requires it on create, on «Editar datos de la casa» and on
  each import row.
- `district_code` is unchanged and optional again.

### `business` (spec 027)

| Column | Type | Rules |
|---|---|---|
| `zone_id` | uuid null | was required and chosen in the form; now nullable, FK ON DELETE SET NULL, written only by `located_zone` |
| `country` | char(2) not null | default `CR`; `^[A-Z]{2}$` (`business_country_valid`). Every business is `CR` until the business address offers other countries (FR-008c) |

- New index `business_country_location_idx (country, latitude, longitude)`: the guest list filters
  on the house's country and a bounding box before computing the exact distance (FR-011b, R16).
- `business_zone_status_idx` is dropped with the required zone.

## New tables

### `benefit_code` (tenant table)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `workspace_id` | uuid not null | FK `workspace` ON DELETE CASCADE; must equal the stay's workspace (checked in `benefit_code_ensure`) |
| `stay_id` | uuid not null | FK `stay` ON DELETE CASCADE |
| `zone_id` | uuid null | FK `zone` ON DELETE RESTRICT; partial index `benefit_code_zone_idx`; the zone the code was made in, null for a code made outside every zone (country prefix) |
| `code` | text not null | unique (`benefit_code_code_uq`); check `^[A-Z]{2,3}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$` |
| `extended_until` | date null | checkout + 1 … checkout + 30 days when written (trigger); clamped on read. *Since 2026-12-27 no longer read or written by the API: the column and its data stay (no destructive migration)* |
| `revoked_at` | timestamptz null | set once, never cleared (trigger) |
| `created_at` | timestamptz not null | default `now()` |

- Partial unique index `benefit_code_stay_live_uq (stay_id) WHERE revoked_at IS NULL`: one live code
  per stay. Index `benefit_code_workspace_idx (workspace_id)`.
- Validity (computed, research R3; amended 2026-12-27): from `created_at` to the end of
  `checkout_date + 30`, in the property's time zone, for every stay; never valid once `revoked_at`
  is set. Until 2026-12-27 it ran from 00:00 on the check-in day to the end of
  `max(checkout_date, least(extended_until, checkout_date + 30))`.
- RLS enabled and forced:
  - `benefit_code_system` (`TO CURRENT_USER USING (true)`);
  - `benefit_code_member_read`: `TO guidesk_app USING (workspace_id = app_current_workspace_id())`
    (any member, like stays);
  - `benefit_code_manage_update`: `TO guidesk_app USING/WITH CHECK (workspace_id =
    app_current_workspace_id() AND app_current_workspace_role() IN ('owner','admin'))`;
  - `benefit_code_staff_read`: `TO guidesk_app USING (app_is_staff())`.
- Grants to `guidesk_app`: `SELECT`; `UPDATE (extended_until)`. No `INSERT` or `DELETE`. Since
  2026-12-27 no route writes `extended_until`; the grant, the policy and the trigger below stay in
  the database.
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
| `purchase_date` | date not null | checked in the API: from the day the code was created (amended 2026-12-27; the check-in day before) to today, and not after the code's last day |
| `approx_amount_crc` | integer not null | 1 … 5,000,000 |
| `note` | text null | ≤ 500 characters |
| `status` | text not null | `pending` (default) or `reviewed` (spec 033) |
| `created_at` | timestamptz not null | default `now()` |

- Index `missing_purchase_report_status_idx (status, created_at)` for A4.
- RLS enabled and forced: `_system`; `missing_purchase_report_staff_read` (`app_is_staff()`). No grants
  to `guidesk_app`. Guests write through the system handle after the session check.

## Functions and triggers (custom migration)

Every function pins `search_path = pg_catalog, public`, qualifies its names and is revoked from
`PUBLIC` (see 0042).

| Name | Kind | What it does |
|---|---|---|
| `geo_distance_m(lat1, lng1, lat2, lng2)` | function, `IMMUTABLE` | haversine metres on a 6,371 km sphere, the same formula as `distanceMeters` in `@guidesk/domain` |
| `zone_for_point(lat, lng)` | function, `STABLE`, `SECURITY DEFINER` | the zone whose circle contains the point, nearest center first, then the prefix that sorts first; null without a point or outside every circle. A scan of the zones (designed for 50) |
| `located_zone` | trigger BEFORE INSERT OR UPDATE OF latitude, longitude, zone_id ON `property` and `business` | sets `zone_id` from the pin, so nothing else can write it |
| `zone_circle_changed` | trigger AFTER INSERT OR DELETE OR UPDATE OF center_latitude, center_longitude, radius_km ON `zone` | recomputes `zone_id` for properties and businesses that were in the zone or whose pin is in the circle's bounding box; codes keep their prefix |
| `benefit_code_draw(prefix text)` | function, `VOLATILE` | 8 unbiased symbols from `uuid_send(gen_random_uuid())` bytes (research R5), returns `PREFIX-XXXX-XXXX` |
| `benefit_code_target(stay_id uuid)` | function, `STABLE`, `SECURITY DEFINER` | for a stay that is `active`, not `may_be_block`, not a duplicate, with checkout today or later in the property's time zone and a property with a pin: the zone id and the prefix (the zone's, or the property's country code outside every zone); no row otherwise |
| `benefit_code_ensure(stay_id uuid)` | function, `SECURITY DEFINER` | creates the live code when the stay qualifies and has none; retries on a `code` collision |
| `benefit_code_revoke(stay_id uuid)` | function, `SECURITY DEFINER` | sets `revoked_at` on the live code |
| `stay_benefit_code` | trigger AFTER INSERT, and AFTER UPDATE OF status, check_in_date, checkout_date, may_be_block, duplicate_of_id ON `stay` | revokes when the stay stops qualifying by status, block or duplicate; ensures otherwise |
| `property_benefit_codes` | trigger AFTER UPDATE OF latitude, longitude, country ON `property` | ensures for the property's current and future stays; a move revokes nothing |

- A stay whose checkout passes simply stops qualifying for new codes; its code is not revoked (it
  expires by validity, at the end of checkout + 30; amended 2026-12-27).
- Backfill at the end of the custom migration: zones from existing pins (a 027 business's chosen
  zone is replaced by its pin's), then `SELECT benefit_code_ensure(id) FROM stay WHERE status =
  'active'` (the function filters the rest).

## Domain (packages/domain/src/benefits/)

| Module | Exports |
|---|---|
| `code.ts` | `BENEFIT_CODE_ALPHABET`, `parseBenefitCode(input, knownPrefixes)` → `{ code } \| { error: "format" \| "unknown_prefix" }`, `formatBenefitCodeForSpeech(code)` |
| `validity.ts` | `benefitCodeValidity({ checkoutDate, revokedAt, timeZone }, now)` → `{ endsAt, lastDay, state: "active" \| "expired" \| "revoked" }` (`endsAt` is the instant after `lastDay`); `codeLastDay(checkoutDate)` (checkout + 30) and `codeEndsAt(checkoutDate, timeZone)`. *Amended 2026-12-27: no `upcoming` state, no `checkInDate` or `extendedUntil` input, and `maxExtensionDate` is gone* |
| `property-link.ts` | `stayForPropertyLink(stays, property, now)` (research R9) |
| `points.ts` | `pointsForPurchase(totalCrc)`, `POINTS_PER_COLONES = 1000` |
| `distance.ts` | `formatDistance(meters, locale)`, `BENEFITS_RADII_KM` (10, 25, 50, 100), `nextBenefitsRadius(km)`, `boundingBox(pin, km)`; the distance is `distanceMeters` in `maps/links.ts` (shared with spec 026) |
| `hours.ts` | `isOpenNow(hours, timeZone, now)` |
| `limits.ts` | `MISSING_REPORTS_PER_DAY = 5`, `MISSING_REPORTS_PER_CODE = 20`, `MISSING_REPORT_MAX_CRC = 5_000_000`, `CODE_DAYS_AFTER_CHECKOUT = 30` (was `CODE_EXTENSION_DAYS` until 2026-12-27) |

## Retention and data classes

- Codes, points entries and reports go with their stay (cascade); stays follow today's retention.
- `docs/architecture/security.md` §3 gains "Benefits code: Confidential (a bearer token for
  discounts and points)", "points history" and "missing-purchase reports" with this retention.
