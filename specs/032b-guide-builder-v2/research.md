# Research: Guide builder v2 (032b)

## R1 One builder component for the two kept routes

- **Decision**: `GuideBuilder` (client) renders both `/guide` and `/guide/sections/{id}`.
  - With no open block, desktop opens `arrival` and phones show only the list.
  - With an open block, phones show only the editor, with a back link.
  - The panes switch with CSS at 1024 px (`.builder[data-open]`). The guide is read once (`GET
    …/guide`) and the open block comes from that view.
  - Selecting a block on desktop updates the URL with `router.replace` and keeps the list mounted.
- **Rationale**: the kept routes stay linkable. Preguntas already links to `/guide/sections/{id}`.
  One component keeps the editor budget in one chunk.
- **Alternatives**: a parallel-route layout (more files, same JS); a query parameter (would break
  the links from 032a).

## R2 Block cover photo

- **Decision**: a new nullable `guide_section.cover_media_id` pointing to `media_object`.
  - `PATCH …/sections/{id}` accepts `coverMediaId` (or `null`). The media must be a ready image of
    the same property.
  - The snapshot's section gains an optional `coverMediaId`. The guest block page renders it as
    the existing `.hero` cover through the media URL builder.
  - Old snapshots have no cover and render as today.
- **Rationale**: the block photo is drawn in H6 and G2, and nothing holds it today. A separate
  column keeps the photo out of the item list and its limits.
- **Alternatives**: the first image item as the cover. It would repeat in the photo strip and
  could not be changed without reordering.

## R3 The fixed «Bienvenida y check-in» block

- **Decision**: `arrival` is the fixed block, with rules in `packages/domain`:
  - `orderWithFixedFirst` keeps it at position 0. The order endpoint refuses a body that moves it,
    with 422 `fixed_block`.
  - Today's delete refuses standard kinds, and hiding `arrival` is refused (`fixed_block`).
  - The share eligibility excludes `arrival`.
  - The editor opens with the steps list and a link to `/properties/{id}/details`.
- **Rationale**: arrival already holds the check-in facts and steps (specs 003 and 026).

## R4 Sharing a block (Q3, question 6)

- **Decision**: keep spec 003's model, where a shared block belongs to a standard kind and every
  house's block of that kind shows its items, unless the guide links it as `exclude` or
  `override`.
  - **Share**: `POST …/guide/sections/{id}/share {propertyIds, allProperties}`.
    - It is allowed for standard kinds other than `arrival`, with no protected fields and under
      `MAX_SHARED_BLOCKS`.
    - In one transaction it creates `shared_block` (kind, name = block title or kind name,
      `all_properties`) and moves the section's own items into it as draft block items. It adds
      `exclude` links for the workspace's guides not chosen, and marks the block and the guide
      unpublished.
  - **Houses**: `PUT …/shared-blocks/{id}/properties {propertyIds, allProperties}` rewrites the
    `exclude` links. A ticked house loses its exclude; an `override` (a copy) stays until the host
    re-ticks the house.
  - **New houses**: `createGuideForProperty` adds `exclude` links for every block with
    `all_properties = false`.
  - **Copy**: «Hacer una copia solo para esta casa» is today's `override`.
  - **Publish**: the guide's publish first publishes each shared block it uses that has
    unpublished changes, in the same transaction, then builds the snapshot. It enqueues today's
    `shared-block.publish` fan-out for the other guides.
  - **Publish dialog**: `publish-check` returns `sharedHouses` (names of the other published
    houses each block reaches).
  - **Editing**: in the editor, a shared block's items are edited through today's shared-block
    item endpoints, with the line «Compartido con N casas…».
  - **Removed**: the guide-side `DELETE …/guide/shared-blocks/{id}/link` (reset and include-again
    are replaced by the houses list), the panel and «La versión compartida cambió».
    `based_on_revision` stays as data.
- **Rationale**: publishing, translations, versions, the agent and the fan-out already work on
  this model. Spec 003's tests stay valid.
- **Alternatives**: shared blocks as top-level blocks with their own position. That would mean
  rebuilding the snapshot, completeness, the agent context and the fan-out (question 6 asks the
  founder).
- **Existing blocks**: `all_properties` defaults to `true`, which is today's behaviour, so nothing
  changes for existing data.

## R5 AI help in the builder

- **Decision**: the guide view gains `aiHelp: {used, cap, renewsAt}` from `ai_help_usage` and
  `network_setting`.
  - The card's actions spend it as they do today: the interview start and the redraft.
  - **«Leer el anuncio»** runs today's extraction (`POST /extractions`, submit, poll), shows
    today's review of found items, then calls a new `POST …/properties/{id}/listing-content/apply
    {extractionRequestId, contentItems}`. That call:
    - spends one AI help;
    - upserts the listing content with the extraction's source;
    - clears the extraction's input text;
    - deletes the guide's unreviewed `listing` items;
    - enqueues today's `guide.draft` job.
    The job then places the new items unreviewed. Reviewed content is never touched.
  - **«Leer un manual»** (question 7) opens today's uploads flow in a sheet. It spends no AI help,
    as today.
- **Rationale**: it reuses the reader and its prompts, so no paid evals. The draft job already
  adds only unreviewed items after a block's own.

## R6 Test chat (Q10)

- **Decision**:
  - The test runs as today (published guide, `assistant_test`, worker job).
  - The per-user hourly limit is replaced by a workspace daily count of 30 (`consumeDailyCount`,
    key `assistant-test:{workspaceId}:{day}`, day in UTC like the AI daily limit), refused with 429
    `tests_paused` and the reset time.
  - The worker no longer calls `recordUsage` for tests and skips the budget stop. Cost stays in the
    test's `agent_trace` for staff.
  - `TestChat` lives in the preview, with bubbles, the source chip from `sectionIds`, polling, and a
    sheet on phones. `AssistantTestPanel` and its place in assistant settings are deleted.
- **Rationale**: Q10 says tests do not count against replies and have their own cap.

## R7 Preview views

- **Decision**: `GET …/guide/preview` gains `view=stay|property|outside` (default `property`). The
  response gains `checkIn`:
  - the access method label and the check-in and check-out times, in every view;
  - for `stay` only, the code slots as `{label, masked: true}`, never values;
  - for `outside`, the G8 note that the codes show during the stay.
  Item placeholders stay labels.
- **Rationale**: the host sees where codes appear without revealing them, so no step-up is
  needed.

## R8 Block order

- **Decision**: keep spec 022's drag handle and keyboard reorder, from `item-card` and the
  section list, adapted to `BlockList`. One `PUT …/sections/order` per drop, with the order
  announced through the live region. A fixed first row has no handle.

## R9 «Más» menu

- **Decision**: a disclosure menu button in the header with three links (Versiones,
  Traducciones, Datos protegidos) and «Despublicar» for owners and admins. Each target page gets
  the back link «‹ Guía». The uploads page and route are deleted and redirected to `/guide` until
  2027-03-08.

## R10 H4 hub and template

- **Decision**:
  - **Start options**: the API returns `blank` and `csv` only, and the portal shows «A mano» and
    «Con la plantilla» plus the more-than-10 note. `/properties/new/listing` redirects to
    `/properties/new`.
  - **Listing flow**: `ListingFlow`'s paste and screenshots steps become `ListingReader`, used by
    H6. The property-creation part is deleted.
  - **Template**: `CSV_COLUMNS` gains `wifiNetwork`, `wifiPassword` (restricted, stored as the
    property's Wi-Fi password field like the codes) and `houseRules` (stored as listing content
    `house_rules`, which the draft job places without AI).
  - **Review**: it shows Casa, Wi-Fi (network or «Falta»), Horarios, Código («Lista» or «Se crea
    sin código») and Estado. The error file empties `wifiPassword` as it does the codes.

## R11 Redirects

- **Decision**: remove the two `/shared-content` entries (spec Clarifications). Add
  `/properties/{id}/guide/uploads` → `/properties/{id}/guide` and `/properties/new/listing` →
  `/properties/new`, until 2027-03-08.

## R12 Budgets

- **Decision**: `GuideBuilder` loads the item editors, the media upload, the publish dialog, the
  share control and the sheets lazily (`next/dynamic`), as today's section editor does. It stays
  within 130 KB. The preview's test chat is lazy too.
