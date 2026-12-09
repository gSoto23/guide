# Data Model: Simplification (migration 0041)

One forward migration, `packages/db/migrations/0041_simplification.sql`, runs in one transaction.
Order: drop the policies, triggers and CHECKs that read dropped columns → map rows → drop
constraints and indexes → drop columns → drop tables → recreate constraints → drop orphaned
functions and revoke member writes. Staging data is synthetic; the founder allowed these drops on
2026-12-08. No new index is added; `assistant_instruction_version_scope_idx` is recreated on
`workspace_id` alone once the property column goes.

## 1. Row mappings (before any CHECK is recreated)

| Table.column | From | To |
|---|---|---|
| `agent_trace` | rows with `copilot_run_id IS NOT NULL` | deleted |
| `agent_trace.reason`, `conversation.needs_host_reason` | `draft_ready`, `taken_over` | `not_confident` |
| `agent_trace.decision` | `drafted` | `held` |
| `conversation.status` | `done` | `open` |
| `chat_message` | `author = 'host'` | deleted |
| `assistant_settings` | property rows (`property_id IS NOT NULL`) | deleted |
| `assistant_instruction_version` | property rows (`property_id IS NOT NULL`) | deleted, after the `agent_trace.property_instruction_version_id` FK is dropped |
| `assistant_test.outcome` | `draft` | `held` |
| `property.source` | `pms`, `duplicate` | `manual` |
| `listing_content.source` | `pms`, `duplicate` | `listing_text` |
| `stay.source` | `pms` | `manual` |
| `stay.guest_details_source` | `pms` | `host` |
| `import_run` | `kind = 'pms'` (and their `import_item` rows) | deleted |
| `restricted_value.source` | `pms` | `host` |
| `guide_item.source` | `pms` | `listing` |
| `vault` ciphertext referenced by `pms_connection.credential_ciphertext` | — | deleted with the table (no separate vault table holds it; confirmed when writing the SQL) |

The targets are values the current CHECKs already allow (`chat.ts`, `assistant.ts`,
`properties.ts`, `stays.ts`, `guides.ts`); `manual` is not in the `listing_content`,
`restricted_value` or `guide_item` lists, so those map to the closest source each list has.

## 2. Tables dropped

| Feature | Tables | Triggers and functions dropped first |
|---|---|---|
| Copilot | `copilot_run` | `copilot_run_matches_property` |
| Inbox | `conversation_presence`, `assistant_suggestion_dismissal`, `agent_draft` | function `conversation_presence_matches()` (dropped after its table) |
| Quiet hours | `chat_held_notice` | — |
| Property assistant settings | — (rows only) | triggers `assistant_settings_matches_property`, `assistant_instruction_version_matches_property`; `assistant_scope_matches()` stays for `assistant_test` |
| Explore | `experience`, `experience_destination`, `experience_partner_reference`, `experience_refresh`, `experience_click_daily`, `explore_open_daily`, `explore_settings` | `explore_settings_matches_property`, `explore_open_daily_matches_property`, `experience_click_daily_matches_property` |
| Payments | `payment_refund`, `payment_order`, `payment_event`, `payout_account` | — |
| PMS | `pms_connection` | — (stay and property triggers are redefined if they read dropped columns; §4) |

Policies and grants go with their tables.

## 3. Columns, constraints and indexes dropped

| Table | Dropped |
|---|---|
| `agent_trace` | `copilot_run_id` (+ FK, `agent_trace_copilot_idx`, its column grant); `autonomy`, `autonomy_source`, `quiet_hours`, `property_instruction_version_id` (+ FK), `sent_by` (+ FK), `edited` (+ grants); CHECK `agent_trace_subject` (recreated as exactly one of `conversation_id`, `assistant_test_id`, since assistant tests keep their traces) |
| `conversation` | `done_at`, `done_by`, `taken_over_by`, `taken_over_at` (+ grants); CHECKs `conversation_done_consistent`, `conversation_taken_over_consistent`; index `conversation_inbox_idx`; CHECK `conversation_status_valid` recreated without `done` |
| `assistant_settings` | `property_id` (+ FK; `assistant_settings_scope_uq` replaced by `assistant_settings_workspace_uq`), `autonomy`, `quiet_enabled`, `quiet_start`, `quiet_end`, `own_groups` (+ CHECKs `assistant_settings_own_groups_valid`, `assistant_settings_quiet_valid`): with one row per workspace nothing is inherited |
| `assistant_instruction_version` | `property_id` (+ FK) |
| `chat_message` | `author_user_id` (+ FK) |
| `workspace` | `platform_fee_bps` (+ CHECK `workspace_platform_fee_bps_range`) |
| `property` | `source_provider`, `pms_connection_id`, `external_id`, `pms_status`, `duplicated_from_id` (+ FKs, `property_pms_connection_idx`, `property_external_uq`, CHECKs `property_source_provider_valid`, `property_pms_status_valid`) |
| `stay` | `pms_connection_id` (+ `stay_pms_uid_uq`); CHECK `stay_source_links` recreated without the PMS branch |
| `import_run` | `pms_connection_id` |
| `import_item` | `external_id` (PMS listing IDs only) |
| `restricted_value` | `source_field` (+ CHECK `restricted_value_pms_source_field`); `restricted_value_property_idx` recreated on `property_id` alone. The `restricted_value_public` view does not read the column |

## 4. Constraints and policies recreated

| Object | New definition |
|---|---|
| `agent_trace` reason and decision CHECKs | without `draft_ready`, `taken_over`, `drafted` |
| `conversation_status_valid` | `open`, `needs_host` |
| `chat_message` author CHECK | `guest`, `assistant` |
| `assistant_settings_workspace_uq` | `UNIQUE (workspace_id)` |
| Policy `chat_message_insert` | dropped, and `INSERT` on `chat_message` revoked from `guidesk_app`: members write no messages; guests and the assistant write through the system connection |
| Policies `conversation_update`, `agent_trace_update` | dropped, and `UPDATE` on `conversation` revoked from `guidesk_app`: members no longer reply, take over, send drafts or mark conversations done |
| `assistant_test.outcome` CHECK | without `draft` |
| `property.source`, `listing_content.source` | without `pms`, `duplicate` |
| `stay.source`, `stay.guest_details_source` | without `pms` |
| `import_run.kind` | without `pms` |
| `restricted_value.source`, `guide_item.source` | without `pms` (`copy` stays: shared blocks use it) |
| Trigger functions on `stay` (0017, 0040) | redefined only if their bodies read `pms_connection_id`; behavior otherwise unchanged |

`app_can_handle_conversations()` stays (0027 and 0033 use it).

## 5. Entities after the change

- **Guest conversation**: `open` or `needs_host` (no done, take-over or presence); messages from
  the guest and the assistant only.
- **Agent trace**: one per chat decision, always tied to a conversation; decisions `answered`,
  `held`, `pointer`, `greeting`, `paused`; the reason the unanswered view reads.
- **Assistant settings**: one row per workspace: tone, instructions, contacts, languages.
- **Service request**: statuses `waiting`, `confirmed`, `declined`, `cancelled`, `host_cancelled`,
  `expired`; price kept for display; no payment.
- **Property**: sources `manual`, `listing_text`, `csv`; no PMS or duplicate fields.

## 6. Verification

- The integration test suite migrates a fresh database to 0041.
- A dedicated migration test loads a database at 0040 with one synthetic row for each mapped value
  in §1, runs 0041, and checks the mappings, that every dropped object is gone, and that
  `pnpm lint:rls` passes.
