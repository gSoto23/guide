# Host API changes: 032c

All routes are under `/api/v1/workspaces/:ws`, and need a member session as today. Errors use
today's problem format.

## GET /analytics (changed)

**Query**: `period` = `7` | `30` | `90` (required); `propertyId` (uuid, optional). The query stays
strict: unknown keys are refused with 422, as today.

**Capability**: `conversations.handle` (owner, admin, agent), as today.

**Response** `AnalyticsSummary`:

```ts
interface AnalyticsSummary {
  period: { days: 7 | 30 | 90; timeZones: string[]; utcFallback: boolean };
  scope:
    | { kind: "workspace" }
    | { kind: "property"; propertyId: string; propertyName: string; removed: boolean };
  guideValue: {
    stays: number;        // active stays that checked in during the period
    staysOpened: number;  // of those, stays whose guide was opened
    stayOpens: number;    // stay-link opens in the period
    questions: number;    // guest questions
    answered: number;     // answered or pointer
    unanswered: number;   // Preguntas' "couldn't answer" reasons
  };
  opensByDay: { day: string /* YYYY-MM-DD */; opens: number }[]; // every day, zeros included
  network: {
    purchases: number;
    salesCrc: number;
    savedCrc: number;
    earningsCrc?: number; // present only when can(role, "earnings.manage")
  };
  topBusinesses: { businessId: string; name: string; purchases: number }[]; // ≤ 5
  topics: { topic: AnalyticsTopicKey; count: number }[];
  requests: {
    made: number;
    byStatus: { status: AnalyticsRequestStatus; count: number }[];
    staysWithRequest: number;
  };
}
```

**Removed**:
- `comparable`, `views`, the top-level `staysOpened`, `questions` and `escalations`;
- the top-level `unanswered` and `properties`;
- every `previous` value.

**Errors**:
- `404` with a log entry when `propertyId` is not a house of this workspace (as today);
- `422` for a bad period or an unknown key.

**Role matrix**:

| Role | Response |
|---|---|
| Owner | Full summary, with `network.earningsCrc` |
| Admin | Full summary, with `network.earningsCrc` |
| Agent | Full summary, with no `earningsCrc` key at all |
| Removed member | 403/404, as today |

## GET /properties/:pid/guide/preview (changed)

**Query**: `source` = `draft` (default) | `published` | a version number; `lang` = `es` | `en`;
`view` = `stay` | `property` (default) | `outside`. Strict.

**Capability**: today's guide-read capability. Invitados may read, as today.

**Response** `GuidePreview`:

```ts
interface GuidePreview {
  source: "draft" | "published" | "version";
  version: number | null;
  guidePublished: boolean;
  languages: GuideLanguage[];
  language: GuideLanguage;
  view: "stay" | "property" | "outside";
  guide: GuestGuide; // the guest page's contract (packages/contracts/src/guest.ts)
}
```

**Guarantees**:
- `guide` never holds a locked value. The only exception is a Wi-Fi password the host made
  public.
- `guide.benefits` is `null` or `{ propertyLinkCode: SAMPLE }`, where `SAMPLE.code === "EJEMPLO"`.
- No write happens: no opens, reveals, sessions or replies.

**Removed**: `propertyName`, `sections`, `lockedFields` and `checkIn` (moved into `guide`).

**Errors**:
- `404` for another workspace's house or an unknown version;
- `409 guide_not_published` for `source=published` before the first publish, as today.

`GET /properties/:pid/guide/versions/:number` keeps its shape. Only the preview read changes.

## Unchanged endpoints that 032c's pages use

| Card or page | Endpoints | Who may write |
|---|---|---|
| Ajustes › Asistente | `GET/PUT /assistant`, `GET/PUT /contact` | Owner, admin (`workspace.settings`) |
| Ajustes › Plan | `GET /plan` | Read: owner, admin |
| Ajustes › Equipo | `GET/PATCH/DELETE /members…`, `GET/POST/DELETE /invitations…` | Owner, admin, with step-up where today |
| Cuenta › Espacio de trabajo | `PATCH /` (name), `/ownership-transfer`, leave, delete, restore | As today |

## Guide and shared-block writes (behavior change only)

- Every guide draft write recomputes `hasUnpublishedChanges` by snapshot comparison (data-model).
  Shared-block writes do the same for the shared block's own flag.
- Shared-block publish, share, unshare and delete, and `PATCH /properties/:pid` fact changes,
  recompute each affected house's stored score in the same transaction.

## Portal routes

| Route | Change |
|---|---|
| `/{locale}/analytics` | H13 |
| `/{locale}/properties/{id}/analytics` | Redirect → `/{locale}/analytics?propertyId={id}` |
| `/{locale}/settings` | H14, one page |
| `/{locale}/settings/assistant`, `/plan`, `/members` | Redirect → `/{locale}/settings#asistente`, `#plan`, `#equipo` |
| `/{locale}/settings/workspace` | Redirect → `/{locale}/settings/account#espacio` |
| `/{locale}/properties/{id}/guide/preview` | Whole guest page; CSP adds `frame-src https://www.google.com` on this route only |
| `/{locale}/guest-ui.css` | New route handler: the guest stylesheet, `text/css`, hashed query, long cache |
