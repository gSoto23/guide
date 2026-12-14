# Host API changes: Guide builder v2 (032b)

All paths are under `/api/v1/workspaces/{workspaceId}`. The roles are:

- **edit**: owners and admins, plus members with the guide-editing permission;
- **read**: every member.

## Guide

| Method and path | Role | Change |
|---|---|---|
| `GET /properties/{pid}/guide` | read | Adds `aiHelp: {used, cap, renewsAt}` and `cover` (a media view or null) per section. `sharedBlocks` lists every shared block of the workspace with `houses`, `allProperties`, `published`, `hasUnpublishedChanges` and `revision`; `behind` is removed. Sections show their shared blocks' draft items (with `sharedBlockId`), and `hasUnpublishedChanges` is also true while a shared block in use has unpublished changes. |
| `PATCH /properties/{pid}/guide/sections/{sid}` | edit | Accepts `coverMediaId: uuid \| null`. Returns 422 `invalid_media` when the media is not a ready image of the workspace. Returns 422 `fixed_block` when it hides `arrival`. |
| `PUT /properties/{pid}/guide/sections/order` | edit | Returns 422 `fixed_block` when `arrival` is not first. |
| `POST /properties/{pid}/guide/sections/{sid}/share` | edit | Body `{propertyIds: uuid[], allProperties: boolean}`. Returns 201 with the section view. Facts stay with the house. Errors: 422 `not_shareable` with `reason` `fixed_block`, `custom` or `locked_field`; 422 `shared_block_limit`; 404 for houses outside the workspace. |
| `GET /properties/{pid}/guide/publish-check` | edit | Adds `sharedHouses: {blockId, names[]}[]`. |
| `POST /properties/{pid}/guide/publish` | edit | Also publishes the shared blocks it uses that have unpublished changes, then fans them out. |
| `DELETE /properties/{pid}/guide/shared-blocks/{bid}/link` and `POST …/shared-blocks/{bid}/exclude` | — | Removed: the houses list replaces them. |
| `GET /properties/{pid}/guide/preview` | read | Adds the query `view=stay\|property\|outside` and the response field `checkIn: {method, checkInTime, checkoutTime, codes: {label, masked: true}[]}`. `codes` is empty unless `view=stay`, and the response never carries a value. |

## Shared blocks

| Method and path | Role | Change |
|---|---|---|
| `PUT /shared-blocks/{bid}/properties` | edit | Body `{propertyIds: uuid[], allProperties: boolean}`. Rewrites the exclude links and returns `SharedBlockProperties`. |

## Listing reader on an existing house

| Method and path | Role | Change |
|---|---|---|
| `POST /properties/{pid}/listing-content/apply` | edit | New. Body `{extractionRequestId, contentItems}`. The extraction must have succeeded and belong to no property. Spends one AI help (429 `ai_help_limit_reached` with `renewsAt`). Upserts the listing content, clears the input, replaces the unreviewed `listing` items and enqueues `guide.draft`. Returns 202. |

## Test chat

| Method and path | Role | Change |
|---|---|---|
| `POST /properties/{pid}/assistant/tests` | edit | The cap is now 30 per workspace per day (429 `tests_paused` with `retryAfterSeconds`). Tests no longer count as replies or stop at the monthly limit. |

## Start options and template

| Method and path | Role | Change |
|---|---|---|
| `GET /properties/start-options` | edit | Options are `blank` and `csv` only. |
| CSV import (`/imports`) | edit | Adds the columns `wifiNetwork`, `wifiPassword` (restricted) and `houseRules`. Each review row adds `wifi: string \| null`, `times` and `code: "ready" \| "missing"`. The error file empties `wifiPassword`. |

## Role matrix (tested per changed endpoint)

| Caller | Share or houses | Cover or order | Apply listing | Test | Preview |
|---|---|---|---|---|---|
| Owner or admin | yes | yes | yes | yes | yes |
| Invitado | 403 | 403 | 403 | 403 | yes |
| Other workspace | 404 | 404 | 404 | 404 | 404 |
