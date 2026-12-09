# Data model: Guide v2

Migrations follow 0042 (the SCL-B-20 fix). drizzle-kit generates the schema migrations, and the
RLS for the new table is written by hand, as for 0027.

## Migration 0043: house data (`property`)

| Column | Type | Rule |
|---|---|---|
| `access_method` | text, null | One of `keybox`, `gate`, `gate_keybox`, `in_person`, `reception` |
| `check_in_note` | text, null | 1–200 characters |
| `wifi_network` | text, null | 1–64 characters |
| `district_code` | char(5), null | Digits; must exist in the static list (checked in the API, not in SQL) |
| `latitude`, `longitude` | double precision, null | Both or neither; −90..90 and −180..180 |
| `health_center_name` | text, null | 1–80 characters |
| `health_center_phone` | text, null | 8–15 digits |
| `health_center_hours` | text, null | 1–80 characters |
| `health_center_latitude`, `health_center_longitude` | double precision, null | Both or neither; in range |
| `gate_code_field_id`, `lockbox_code_field_id`, `wifi_password_field_id` | uuid, null | FK `restricted_value(id)` ON DELETE SET NULL; the field must belong to the same property and have the matching kind (checked in the API and by a trigger) |

**Required codes per method:**
- `keybox` → `lockbox_code_field_id`;
- `gate` → `gate_code_field_id`;
- `gate_keybox` → both;
- `in_person` and `reception` → none.

A missing code is allowed and shown as missing in the overview (spec US2-1).

**Costa Rica address:**
- `address_line1` holds otras señas (1–200 characters);
- `city` holds the cantón name and `region` the provincia name, both written by the API from
  `district_code`;
- `postal_code` defaults to the district code and stays editable.

When `district_code` is set, `country` must be `CR`.

**Grants:** `property` already grants table-level SELECT, INSERT and UPDATE to `guidesk_app`
(0017), so the new columns need none. The member view `restricted_value_public` is unchanged.

## Migration 0044: request channels (`workspace_contact`), extras channel

**`workspace_contact`**: one row per workspace, a tenant table.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid, unique, FK `workspace` ON DELETE CASCADE | |
| `whatsapp_number` | text, null | 8–15 digits |
| `whatsapp_enabled` | boolean, default false | Can be true only with a number |
| `email` | text, null | ≤ 254 characters, contains `@` |
| `email_enabled` | boolean, default false | Can be true only with an email |
| `urgent_phone` | text, null | 8–15 digits |
| `version` | integer, default 1 | Optimistic concurrency |
| `updated_by` | text, FK `user` ON DELETE SET NULL | |
| `created_at`, `updated_at` | timestamptz | |

**RLS** (pattern of 0027):
- ENABLE and FORCE row-level security;
- `workspace_contact_system` FOR ALL TO CURRENT_USER;
- a read policy for any member of the current workspace;
- writes through `workspace_contact_upsert(...)`, a SECURITY DEFINER function with
  `SET search_path = pg_catalog, public` and qualified names (see the SCL-B-20 lesson), for owner
  or admin of an active workspace;
- explicit grants: SELECT to `guidesk_app`, EXECUTE on the function.

**`service_request.channel`**: text, null, `whatsapp` or `email`. It is written at creation and
never updated, so the column-level UPDATE grant of 0033 stays as it is.

**Extras statuses:** the stored values are unchanged (see research R4). The domain and contracts
`SERVICE_REQUEST_REASONS` gain `stay`, which the DB already accepts.

## Migration 0045: block media and import codes

- **`guide_item.kind`:** the CHECK adds `step` and `document`; the
  `GUIDE_ITEM_KINDS` lists in db, domain and contracts change together.
- **`guide_item_media`:** the CHECK becomes
  `kind IN ('image','video','document') ⇒ media_id NOT NULL; kind = 'step' ⇒ media optional; others ⇒ null`.
- **`media_object.kind`:** the CHECK adds `document`; `MEDIA_KINDS` adds `document` (PDF,
  ≤ 10 MB, no codec or duration).
- **`import_item`:** adds `gate_code_ciphertext` and `lockbox_code_ciphertext` (bytea, null) with
  their `data_key_id`, as `calendar_url_ciphertext` does; the same column grants pattern.
- **`GUIDE_ITEM_SOURCES`** (domain): drops `pms`, matching db and contracts since 0041. No stored
  row carries it.

## Item texts (no schema change)

| Kind | Text in `guide_item_text` |
|---|---|
| `step` | Two paragraphs: the title (≤ 60) and the line (≤ 160) |
| `document` | One paragraph: the title (≤ 80) |
| `video` | One paragraph: the caption (≤ 140) |

Translation copies these texts like any item text.

## Static data: Costa Rica divisions

`packages/domain/src/properties/cr-divisions.ts`, generated:

```ts
export interface CrDistrict { code: string; name: string; postalCode: string }
export interface CrCanton { code: string; name: string; districts: CrDistrict[] }
export interface CrProvince { code: string; name: string; cantons: CrCanton[] }
export const CR_PROVINCES: readonly CrProvince[];
export function findCrDistrict(code: string): { province; canton; district } | undefined;
export function matchCrDistrict(province: string, canton: string, district: string): string | undefined; // CSV names → code
```

It holds 7 provincias, 84 cantones and 494 distritos, from the IGN district layer of 2026-04-10.

## Derived values (no storage)

- **Booking channel:** `stay.calendar_feed_id → calendar_feed.channel`:
  - `airbnb`, `booking` and `vrbo` map to the same names;
  - `other`, or no feed, maps to `direct`.
- **Health center distance:** haversine from the house pin to the center pin, rounded (R17).
- **Printed address and copy line:** `printAddress` (R12).
- **Plus code for the map frame:** `encodePlusCode(lat, lng)`, 10 digits (R6).

## State: extras request (as shown)

```text
            ┌──────────── pre-approved extra ───────────┐
guest sends ─┤                                           ▼
            └─► waiting (Pendiente) ──host approves──► confirmed (Aprobado)
                     │  └──host rejects (reason)──► declined (Rechazado + reason)
                     ├──guest cancels──► cancelled
                     ├──stay ends / tick──► cancelled (reason stay) or expired
confirmed ──host cancels (reason)──► host_cancelled
```
