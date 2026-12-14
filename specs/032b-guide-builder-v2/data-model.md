# Data Model: Guide builder v2 (032b)

Migration `0062_guide_builder_v2.sql` adds three columns and drops nothing. The tables already
have forced row-level security scoped to the workspace (spec 003, feature 002), so no policy
changes are needed.

## guide_section (changed)

| Column | Type | Rule |
|---|---|---|
| `cover_media_id` | uuid, null | FK `media_object(id)` ON DELETE SET NULL. It must be a ready image of the same property, which the API checks. |

- `arrival` is the fixed block: it stays at position 0, cannot be hidden or deleted, and cannot
  be shared (domain rules, research R3).
- Snapshot sections gain an optional `coverMediaId`. Old snapshots have none.

## shared_block (changed)

| Column | Type | Rule |
|---|---|---|
| `all_properties` | boolean, not null, default `true` | `true`: every house, including new ones, inherits the block unless it is excluded. `false`: a new house starts with an `exclude` link. |

- The default keeps today's behaviour for existing blocks.
- Houses are chosen through `guide_shared_link` (`exclude` for a house left out, `override` for
  «Hacer una copia»), as in spec 003.
- `section_kind` is any standard kind except `arrival` (domain check `canShareKind`).

## import_item (changed)

| Column | Type | Rule |
|---|---|---|
| `wifi_password_ciphertext` | bytea, null | The template's Wi-Fi password, encrypted at validation with the row's data key, like the codes. Cleared once the house is created, the run is cancelled, or retention runs. The `import_item_ciphertext_key` check now covers it. |

## Unchanged, reused

- `ai_help_usage` and `network_setting.ai_help_monthly_cap` hold the house's monthly AI help
  (spec 027).
- `assistant_test` and `agent_trace` hold the test chat. The daily cap uses the existing
  `rate_limit_bucket` through `consumeDailyCount`.
- `listing_content` and `extraction_request` back «Leer el anuncio».
- `property.wifi_network` and `property.wifi_password_field_id` (spec 026) receive the template's
  Wi-Fi columns.

## State: a shared block in a house

```text
inherits (no link) ──untick──▶ excluded (exclude link) ──tick──▶ inherits
inherits ──«Hacer una copia»──▶ copy (override link, own items) ──tick again──▶ inherits
```
