# Host API additions (032a)

All under `/v1/workspaces/{workspaceId}`, signed-in members only, workspace from the path,
shapes in `packages/contracts/src/host.ts` (new) and validated with Zod. Every endpoint has a role
matrix test: owner, admin, invitado (`agent`), a member of another workspace (404), signed out
(401).

## `GET /home`

Inicio (spec FR-006 to FR-009). Role: any member. *(Since 2026-12-16 the shape is the one in
`specs/038-guide-bar-host-screens/contracts/api.md` §1.)*

```ts
{
  date: string;                       // YYYY-MM-DD, workspace's first house's zone or Costa Rica
  tiles: {
    arrivingToday: number;
    pendingRequests: number;
    pendingQuestions: number;
    generatedThisMonthCrc?: number;   // only with earnings.manage
  };
  movements: {                        // today and tomorrow, each house's time zone
    day: "today" | "tomorrow";
    kind: "arrives" | "leaves";
    stayId: string; propertyId: string; propertyName: string;
    guests: number | null; channel: string;
  }[];
  todos: (
    | { kind: "approve_requests"; count: number }
    | { kind: "answer_questions"; count: number }
    | { kind: "finish_guide"; propertyId: string; propertyName: string }   // at most 3
    | { kind: "more_guides"; count: number }
    | { kind: "add_payout_details" }                                        // earnings.manage only
  )[];
  steps: { key: "property" | "guide" | "calendar" | "share" | "payout"; done: boolean }[];
  // "payout" only with earnings.manage
}
```

## `GET /properties/{propertyId}/month`

«Este mes en {casa}» (FR-019). Role: any member; 404 for a removed or foreign property.

```ts
{ month: string; guideOpens: number; answeredQuestions: number; purchases: number;
  generatedCrc?: number }            // generatedCrc only with earnings.manage
```

## Questions (H9)

### `GET /questions?status=pending|resolved&propertyId=&cursor=`

50 per page, newest first; pending = no resolution, active property, last 90 days.

```ts
{ items: {
    traceId: string; propertyId: string; propertyName: string; at: string;
    text: string | null; reason: "no_info" | "reply_cap";
    resolution?: { outcome: "saved" | "discarded"; at: string; by: string | null };
  }[];
  counts: { pending: number };
  next: string | null }
```

### `GET /questions/{traceId}`

The question plus what the card needs to save it.

```ts
{ question: /* as above */;
  blocks: { id: string; title: string }[];      // the house guide's own sections, in order
  hasUnpublishedChanges: boolean;
  canSave: boolean }                             // properties.manage
```

### `POST /questions/{traceId}/save` (owner, admin; idempotent)

```ts
body: { sectionId: string; text: string /* 1–2000, trimmed */; publish: boolean;
        confirmCodes?: boolean }
200: { outcome: "saved"; published: boolean; itemId: string }
```

- 403 for an invitado; 404 for a foreign trace or a section of another guide or a shared block;
  409 `already_resolved`; 409 `contains_access_code` (unless `confirmCodes`); 410
  `section_gone`; 422 for the publish check's problems (nothing saved).

### `POST /questions/{traceId}/discard` (owner, admin, invitado; idempotent)

`200: { outcome: "discarded" }`; 409 `already_resolved`.

## `GET /service-requests/summary?month=YYYY-MM`

«Este mes» in Extras (FR-032). Role: any member. Month defaults to the current Costa Rica
month.

```ts
{ month: string; total: number; approved: number; rejected: number;
  approvedAmounts: { currency: "CRC" | "USD"; amount: number }[] }
```

## Property extras contact (question 6)

- `GET /properties/{propertyId}/extras-contact` (any member):
  `{ whatsappNumber: string | null; email: string | null; workspace: { whatsappNumber; email } }`.
- `PUT /properties/{propertyId}/extras-contact` (owner, admin):
  `{ whatsappNumber: string | null; email: string | null }`; both null deletes the override.

## Removed

- `GET /analytics/unanswered` and its contract (replaced by `GET /questions`).
