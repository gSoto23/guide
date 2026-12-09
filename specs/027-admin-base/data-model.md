# Data model: Admin base (027)

Migrations `0045_admin_base.sql` (generated from `packages/db/src/schema/network.ts` and
`schema/admin.ts`) and `0046_admin_base_rls.sql` (hand-written: function, triggers, policies,
grants, seed of La Fortuna and the settings row). Applied migrations are never edited. All IDs are
random UUIDs. Times are `timestamptz`.

## 0. Existing columns used

- `user.is_staff boolean default false` (spec 001): the staff role (research R1). Set only by the
  `staff:grant` / `staff:revoke` commands.
- `workspace.plan`, `property_limit`, `seat_limit`, `ai_reply_monthly_limit`, `plan_note`, `demo`;
  `ai_top_up`; `chat_usage_daily`: read and changed through the reused plan tool (research R5).

## 1. `admin_action` (append-only)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `staff_user_id` | text, FK `user.id` ON DELETE SET NULL | Required at insert; equals `app_current_user_id()` under `guidesk_app` |
| `action` | text | One of `ADMIN_ACTIONS` (domain): `business.created`, `business.updated`, `business.status_changed`, `offer.version_created`, `offer.version_cancelled`, `access.added`, `access.role_changed`, `access.removed`, `souvenir.created`, `souvenir.updated`, `image.added`, `image.removed`, `account.plan_changed`, `account.top_up_added`, `account.top_up_corrected`, `account.demo_created`, `setting.ai_help_cap_changed` |
| `target_kind` | text | `business`, `offer`, `access`, `souvenir`, `image`, `workspace`, `top_up`, `setting` |
| `target_id` | text | The target's ID (`network_setting` uses `"ai_help_monthly_cap"`) |
| `business_id` | uuid null | Set for business, offer, access and image actions, so a business's history is one indexed read |
| `before` | jsonb null | `adminSnapshot()` output; null on create |
| `after` | jsonb null | `adminSnapshot()` output; null on delete |
| `created_at` | timestamptz default now() | |

- Indexes: `(business_id, created_at desc)`, `(target_kind, target_id, created_at desc)`,
  `(created_at desc)`, and `(staff_user_id)` where not null (0047), so purging a staff account's
  `ON DELETE SET NULL` stays an index read.
- Check: serialized `before` and `after` each ≤ 16 KB.
- Trigger `admin_action_append_only` BEFORE UPDATE OR DELETE raises, except the update that
  only clears `staff_user_id` from inside the foreign key's `ON DELETE SET NULL` when a staff
  account is purged (0047; `pg_trigger_depth() > 1` since 0048, so the table owner cannot do it
  by hand). `REVOKE UPDATE, DELETE, TRUNCATE ON admin_action FROM guidesk_app`.
- RLS: `INSERT` WITH CHECK (`app_is_staff()` AND `staff_user_id = app_current_user_id()`);
  `SELECT` USING (`app_is_staff()`).
- Retention: as `security_event` (SEC-16); added to `docs/architecture/security.md` data classes
  (already listed as "Admin audit log").

## 2. `zone`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `slug` | text unique | `^[a-z0-9-]{2,40}$` |
| `name` | text | 1–60 characters |
| `created_at` | timestamptz | |

Seeded in `0046`: `la-fortuna`, «La Fortuna». RLS: SELECT for staff (028 adds guest reads through
the API). No insert/update grant to `guidesk_app` in this spec.

## 3. `business`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `zone_id` | uuid FK `zone.id` | Required |
| `name` | text | 1–80 characters, trimmed |
| `category` | text | `food`, `tours`, `souvenirs` (shown Comida, Tours, Souvenirs) |
| `contract_signed_on` | date null | Not in the future |
| `district_code` | text null | A code in the static distrito list (026) |
| `address_line1` | text null | Otras señas, ≤ 200 |
| `postal_code` | text null | 5 digits; defaults from the distrito |
| `latitude` / `longitude` | double precision null | Both or neither; inside the 026 Costa Rica bounds |
| `hours` | jsonb | Research R9; default every day closed |
| `instagram_url` / `tiktok_url` / `website_url` | text null | `https`; host `instagram.com`/`www.instagram.com`, `tiktok.com`/`www.tiktok.com`; website any host; ≤ 300 |
| `booking_enabled` | boolean default false | |
| `booking_whatsapp` | text null | E.164 digits without `+` (the 026 phone helper); required when bookings are on |
| `booking_asks_time` / `booking_asks_party` | boolean default true | |
| `status` | text default `active` | `active`, `warned`, `out` |
| `status_reason` | text null | 1–300; required for `warned` and `out`, cleared on `active` |
| `status_changed_at` | timestamptz | |
| `revision` | integer default 0 | Research R15 |
| `created_by` | text FK `user.id` ON DELETE SET NULL | |
| `created_at` / `updated_at` | timestamptz | |

- Indexes: `(zone_id, status)`, `(status, name)`.
- Status transitions (domain `canChangeBusinessStatus`): active→warned, warned→active, out→active,
  active→out, warned→out. Others refused (`409 invalid_transition`).
- «Faltan datos» is computed (`missingBusinessData`): no pin, no current offer, or no ready photo.
- RLS: ALL for staff.

## 4. `business_offer` (versions)

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | What 028 purchases will snapshot |
| `business_id` | uuid FK `business.id` ON DELETE RESTRICT | |
| `guest_discount_bp` | integer | 1–10 000 |
| `guidesk_commission_bp` | integer | ≥ 0 |
| `host_commission_bp` | integer | ≥ 0; with Guidesk's, sum 1–5 000 |
| `condition_es` | text | 1–300 |
| `condition_en` | text null | ≤ 300 |
| `valid_from` | timestamptz | ≥ the save time (minus a 1-minute clock allowance) |
| `created_by` | text FK `user.id` ON DELETE SET NULL | |
| `created_at` | timestamptz | |

- No end is stored: a version ends when the next one starts (domain `offerTimeline`). The offer in
  force at a time `t` is the latest version with `valid_from <= t`.
- Unique `(business_id, valid_from)`; check the bp bounds above.
- Trigger `business_offer_immutable`: refuses every UPDATE except the one that only clears
  `created_by` from inside the foreign key action (a purged staff account; 0047, depth check
  0048), and DELETE when `valid_from <= clock_timestamp()` (0047).
- Each table's `created_by` has a partial index where not null (0047), for the same purge.
- RLS: SELECT, INSERT and DELETE for staff, no UPDATE grant (the trigger limits DELETE to versions
  that have not started).

## 5. `business_access`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `business_id` | uuid FK `business.id` ON DELETE CASCADE | |
| `email` | text | Lowercased, trimmed, ≤ 254, valid address |
| `role` | text | `owner`, `cashier` (Dueño, Caja) |
| `status` | text default `pending` | `pending` (029 adds `active`) |
| `created_by` | text FK `user.id` ON DELETE SET NULL | |
| `created_at` / `updated_at` | timestamptz | |

- Unique `(business_id, email)`; index `(email)`.
- RLS: ALL for staff (029 adds the business-scoped policies).

## 6. `souvenir`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `shop_id` | uuid FK `business.id` ON DELETE RESTRICT | The business is in `souvenirs` and not `out` when saved |
| `name` | text | 1–80 |
| `points` | integer | 1–100 000 |
| `cost_crc` | integer | 1–1 000 000 (whole colones) |
| `active` | boolean default true | Activo / Pausado; cannot be saved as true while the shop is out (`409 shop_out`); a souvenir keeps a shop that left the list, so 028 also checks the shop's status |
| `image_id` | uuid null FK `network_image.id` ON DELETE SET NULL | |
| `revision` | integer default 0 | |
| `created_by` | text FK `user.id` ON DELETE SET NULL | |
| `created_at` / `updated_at` | timestamptz | |

- Index `(shop_id, active)`; unique `(image_id)` where not null (0047): two souvenirs never share
  a photo, so a double submit gets `fields.imageId: ["unavailable"]`. RLS: ALL for staff.

## 7. `network_image`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `business_id` | uuid null FK `business.id` ON DELETE CASCADE | Business photos |
| `position` | integer null | 0–5 for business photos; unique `(business_id, position)` |
| `status` | text default `uploading` | `uploading`, `processing`, `ready`, `rejected` |
| `upload_key` | text | `uploads/{NETWORK_SCOPE_ID}/{id}` (research R11) |
| `object_prefix` | text unique | `media/{NETWORK_SCOPE_ID}/{id}/` |
| `declared_type` | text | `image/jpeg`, `image/png`, `image/webp` (HEIC is converted in the portal first) |
| `declared_size` | integer | ≤ 10 MB |
| `variants` | jsonb default `{}` | As `media_object.variants` |
| `width` / `height` | integer null | |
| `reject_reason` | text null | The file processor's reason, or `scan_timeout` when the malware scan is still pending after 10 minutes, on the job's last try, or when the daily retention job finds the photo still `processing` an hour after it was added |
| `created_by` | text FK `user.id` ON DELETE SET NULL | |
| `created_at` | timestamptz | |

- A business has at most 6 images; souvenirs point to theirs with `souvenir.image_id`.
- RLS: ALL for staff. The worker writes with the owner role.

## 8. `network_setting`

| Column | Type | Rules |
|---|---|---|
| `id` | smallint PK | Check `id = 1` (one row, seeded) |
| `ai_help_monthly_cap` | integer default 30 | 1–1 000 |
| `updated_by` | text null FK `user.id` ON DELETE SET NULL | |
| `updated_at` | timestamptz | |

- RLS: SELECT for every `guidesk_app` session; UPDATE for staff. No INSERT/DELETE grant.

## 9. `ai_help_usage` (tenant table)

| Column | Type | Rules |
|---|---|---|
| `workspace_id` | uuid FK `workspace.id` ON DELETE CASCADE | RLS by workspace |
| `property_id` | uuid FK `property.id` ON DELETE CASCADE | |
| `month` | date | First day of the month (UTC, `monthBounds`) |
| `used` | integer default 0 | ≥ 0 |

- Primary key `(property_id, month)`; index `(workspace_id, month)`.
- RLS: the standard workspace policies (`app_current_workspace_id()`), SELECT/INSERT/UPDATE (`used`)
  for `guidesk_app`.

## 10. Domain constants and helpers

- `packages/domain/src/security-policy.ts`: `STAFF_PASSKEY_WINDOW_MS = 12 h`.
- `packages/domain/src/network/index.ts` (the db schema imports its lists and limits; the
  contracts keep copies checked by `apps/api/test/unit/network-lists.test.ts`):
  `BUSINESS_CATEGORIES`, `BUSINESS_STATUSES`, `BUSINESS_ACCESS_ROLES`, `NETWORK_IMAGE_TYPES`,
  `MAX_NETWORK_IMAGE_BYTES`, `MAX_BUSINESS_PHOTOS`, `MAX_RANGES_PER_DAY`, `closedAllWeek`,
  `canChangeBusinessStatus`, `statusNeedsReason`, `missingBusinessData`, offers (`offerRuleViolations`,
  `businessPaysBp`, `parsePercentToBp`, `formatPercentBp(bp, locale)`, `offerTimeline`), hours
  (`hoursProblems`, `endsAfterMidnight`), `normalizeBusinessLink`, `AI_HELP_CAP_DEFAULT = 30`,
  `AI_HELP_CAP_MAX = 1000`.
- `packages/domain/src/admin/`: `ADMIN_ACTIONS`, `ADMIN_TARGET_KINDS` (they type the
  `admin_action` columns), `ADMIN_SNAPSHOT_MAX_BYTES` (the size check), `adminSnapshot`.
- `packages/domain/src/security-events.ts`: `staff.granted`, `staff.revoked`; the plan and top-up
  events gain `actor` (the staff user) instead of the command's null actor.
