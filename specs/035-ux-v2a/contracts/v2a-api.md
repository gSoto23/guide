# API changes: UX V2a (035)

All endpoints keep their guards: host endpoints need a workspace session and run under row-level
security; admin endpoints need staff, and writes need step-up.

## Question groups (host)

### `GET /v1/questions?status=pending&grouped=true[&propertyId=…][&cursor=…]`

Pending questions grouped by their normalized text (research R11). Without `grouped=true` the
endpoint is unchanged (resolved questions stay ungrouped).

```json
{
  "groups": [
    {
      "key": "tienen un adaptador de enchufe para europa",
      "text": "¿Tienen un adaptador de enchufe para Europa?",
      "count": 10,
      "houses": [{ "id": "…", "name": "Casa Demo Completa" }],
      "latestAt": "2026-12-11T16:26:00.000Z",
      "traceIds": ["…"]
    }
  ],
  "counts": { "pending": 19 },
  "next": null
}
```

- `counts.pending` stays the number of questions (it feeds «Sin respuesta» on Inicio).
- Pages of 50 groups, newest `latestAt` first; `next` is an opaque cursor.

### `POST /v1/questions/groups/answer` (role `properties.manage`)

```json
{ "traceIds": ["…"], "sectionKind": "arrival", "text": "…", "publish": true, "confirmCodes": false }
```

`sectionId` replaces `sectionKind` only when every trace is in one house (a custom block).

- 200 `{ "saved": [{ "propertyId": "…", "itemId": "…", "published": true }], "skipped": [{
  "propertyId": "…", "reason": "no_block" }] }`.
- 404 when any trace is not a pending question of the caller's account; nothing is written.
- 409 `already_resolved` when any trace was resolved meanwhile; 409 `contains_access_code` as for
  one question.
- 403 without `properties.manage`.

### `POST /v1/questions/discard` (same role as discarding one question)

`{ "traceIds": ["…"] }` → 200 `{ "discarded": 12 }`; 404 and 409 as above.

## «Incluir demo» (staff)

| Endpoint | Change |
|---|---|
| `GET /v1/admin/businesses?status=…&includeDemo=true` | New parameter. Unticked: demo businesses are neither listed nor counted; ticked: both. |
| `GET /v1/admin/accounts?includeDemo=true` | New parameter. Unticked: demo accounts are hidden. |
| `GET /v1/admin/collections?includeDemo=true` | The tiles follow the parameter (today: real only). The export stays real only. |
| `GET /v1/admin/payouts?includeDemo=true` | The tiles follow the parameter. The bank list and «Pagado» stay real only. |
| `GET /v1/admin/summary`, purchases and redemptions audits | Unchanged (they already follow it). |

## Plan summary (host)

`GET /v1/plans/summary`: `aiReplies.resetsAt` is the first moment of the next month in Costa Rica
time (`2027-01-01T06:00:00.000Z` in December). Same shape.
