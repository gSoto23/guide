# Data model: Host daily screens (032a)

Migration `0061_host_daily_screens.sql`. Everything else is read from existing tables.

## `question_resolution` (new)

How the host resolved one unanswered question (spec FR-026, research R1).

| Column | Type | Rules |
|---|---|---|
| `trace_id` | uuid, PK | References `agent_trace(id)` ON DELETE CASCADE. One resolution per question |
| `workspace_id` | uuid, not null | References `workspace(id)` ON DELETE CASCADE; must equal the trace's workspace |
| `outcome` | text, not null | `saved` or `discarded` |
| `section_id` | uuid, null | The block the answer went into; references `guide_section(id)` ON DELETE SET NULL; required when `outcome = 'saved'` at insert (checked in the API) |
| `item_id` | uuid, null | The text item created; references `guide_item(id)` ON DELETE SET NULL |
| `published` | boolean, not null, default false | Whether the save published the guide |
| `resolved_by` | uuid, null | References `user(id)` ON DELETE SET NULL (account deletion) |
| `resolved_at` | timestamptz, not null, default now() | |

- Checks: `outcome IN ('saved', 'discarded')`; `outcome = 'saved' OR (section_id IS NULL AND item_id IS NULL AND NOT published)`.
- Index: `(workspace_id, resolved_at DESC)` for the «Resueltas» list; partial indexes on
  `section_id`, `item_id` and `resolved_by` where not null (foreign keys, as review B1 of #97).
- RLS, forced:
  - `question_resolution_system`: the owner role, all rows (system jobs, purges).
  - `question_resolution_read`: `guidesk_app` SELECT where `workspace_id = app_current_workspace_id()`
    and the caller has a role there.
  - `question_resolution_insert`: `guidesk_app` INSERT where the workspace matches, the caller has
    a role, and either `outcome = 'discarded'` or the caller is owner or admin
    (`app_can_manage_assistant`), and the trace belongs to that workspace.
  - No UPDATE or DELETE grant: a resolution never changes (AC-SEC-005).
- Retention: deleted with its trace (cascade), so it follows the chat traces' retention.

## `property_extras_contact` (new; only if question 6 is answered yes)

A house's own channel for extras requests (Q2, research R6).

| Column | Type | Rules |
|---|---|---|
| `property_id` | uuid, PK | References `property(id)` ON DELETE CASCADE |
| `workspace_id` | uuid, not null | References `workspace(id)` ON DELETE CASCADE; equals the property's |
| `whatsapp_number` | text, null | Same E.164 check as `workspace_contact.whatsapp_number` |
| `email` | text, null | Same check as `workspace_contact.email` |
| `updated_by` | uuid, null | References `user(id)` ON DELETE SET NULL |
| `updated_at` | timestamptz, not null, default now() | |

- Check: at least one of `whatsapp_number` and `email` is set (clearing both deletes the row).
- RLS, forced: read for workspace members; insert, update and delete for owners and admins
  (`app_can_manage_assistant`), as `workspace_contact`.
- The guest's extras channel resolves each field as `property_extras_contact` first, then
  `workspace_contact` (enabled values only).

## Read models (no storage)

- **Home summary**: tile counts, arrivals and departures for today and tomorrow, to-dos, first
  steps; earnings fields only for `earnings.manage`.
- **Property month**: guide opens (`guide_open_daily`), answered questions (`agent_trace.decision =
  'answered'` on the house's conversations), network purchases (`purchase` through
  `benefit_code` → `stay` → property, not cancelled), and for `earnings.manage` the share
  generated (`host_earning.property_id`), each for the current month in the house's time zone.
- **Question**: trace id, property id and name, time, guest text, reason (`no_info` or
  `reply_cap`), and, when resolved, outcome, who and when.
- **Requests month summary**: counts of requests, approved, rejected, and approved amounts per
  currency for the current Costa Rica month.
