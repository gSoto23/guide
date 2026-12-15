# Contract: Admin summary and audit API (033)

Every route is under `v1/admin`, behind `@AdminRoute()` (staff only, passkey sign-in within 12
hours; anyone else gets `404 not_found`), with `Cache-Control: no-store`. Request and response
schemas live in `packages/contracts/src/admin-audit.ts` (zod). Money is integer colones. Dates are
ISO strings; months are `YYYY-MM` in Costa Rica time. `includeDemo` is `"true"` or `"false"`
(default false) on every read.

Shared shapes:

- `MaskedCode`: `{ codeId: string | null, masked: string }` (`LF-••••-7KQ2`; `codeId` null when the
  code was deleted).
- `BusinessRef`: `{ id, name, status: "active" | "warned" | "out", demo: boolean }`.
- `AuditCounts`: `{ warnings: number, invoices: number, invoicesFlagged: number, missing: number }`
  (open warnings, purchases to review, of which flagged, pending reports).
- `Page<T>`: `{ items: T[], page: number, hasMore: boolean, counts: AuditCounts }`.

## A1

### `GET summary?month=&includeDemo=`

```ts
AdminSummary = {
  month: string;                 // chosen month
  months: string[];              // the selector: this month and the previous 12
  asOfDay: number | null;        // day of month for the current month, else null
  tiles: { purchases: number; salesCrc: number; commissionCrc: number;
           businessesActive: number; businessesInNetwork: number };
  pending: {
    overdue: { count: number; totalCrc: number };
    warnings: number;
    invoices: { count: number; flagged: number };
    missing: number;
    notRegistering: number;
  };
  sales: { top: { business: BusinessRef; salesCrc: number }[];   // at most 4
           others: { count: number; salesCrc: number } | null };
  split: { hostCrc: number; guideskCrc: number };
}
```

`pending` is as of now whatever the month. `400 invalid_month` for a month outside `months`.

## A4

### `GET warnings?status=open|reviewed&page=&includeDemo=` → `Page<AuditWarningRow> & { notRegistering: NotRegisteringRow[] }`

```ts
AuditWarningRow = {
  id: string;
  rule: "heavy_day" | "heavy_validity" | "heavy_same_business" | "business_paused"
      | "access_locked" | "points_shortfall" | "device_time_odd";
  code: MaskedCode | null;
  businesses: BusinessRef[];       // the warning's business, plus for heavy_day the code's other businesses that day
  detail: { day?: string; purchases?: number; minutes?: number; missingPoints?: number };
  createdAt: string;
  paused: boolean;                 // business_paused and the business is still paused
  review: { by: string | null; at: string; note: string } | null;
}
NotRegisteringRow = { business: BusinessRef; validations: number; bookings: number }
```

Open warnings newest first; reviewed ones by review time, newest first. `notRegistering` is the
current month's list (research R8), only on page 1 of `open`.

### `POST warnings/:warningId/review` `{ note: string }` (1–500) → `AuditWarningRow`

`409 already_reviewed` `{ by, at }` when it was reviewed. Logs `warning.reviewed`.

### `POST businesses/:businessId/pause/lift` (`@AdminStepUp()`) → `{ lifted: true }`

`409 not_paused`. `403 step_up_required` without a passkey check in the last 10 minutes. Logs
`business.pause_lifted`.

### `GET purchases?tab=invoices|all&month=&businessId=&codeId=&page=&includeDemo=` → `Page<PurchaseRow>`

```ts
PurchaseRow = {
  id: string;
  business: BusinessRef;
  code: MaskedCode;
  totalCrc: number;
  commissionCrc: number;           // guidesk + host
  deviceTime: string;
  receivedAt: string;
  late: boolean;
  location: LocationVerdict;
  oddTime: boolean;
  codeWarned: boolean;             // an open warning names the code
  state: "registered" | "corrected" | "cancelled";
  review: "pending" | "correct" | "clarification";
}
LocationVerdict =
  | { kind: "at_business" }
  | { kind: "away"; meters: number }          // rounded to 10
  | { kind: "no_business_pin" }
  | { kind: "purged" };
```

`tab=invoices`: live purchases with review `pending` or `clarification`, flagged first (away, late,
odd time, code warned), newest device time first within each group; `month` is ignored.
`tab=all`: every purchase of `month` (default the current one) newest first; with `codeId`, every
month; with `businessId`, that business. `codeId` rows carry the full code in `code.masked`
(FR-032).

### `GET purchases/:purchaseId` → `PurchaseDetail`

```ts
PurchaseDetail = PurchaseRow & {
  photo: { url: string } | null;   // signed, minutes; null when not ready
  validatedAt: string;
  businessContact: boolean;        // the business has an active owner to write to
  reviewDetail: { by: string | null; at: string; question: string | null } | null;
}
```

### `POST purchases/:purchaseId/review` → `PurchaseDetail`

Body: `{ outcome: "correct" }` or `{ outcome: "clarification", question: string }` (1–500).

- `correct` from pending or clarification; logs `purchase.invoice_correct`.
- `clarification` from pending only; queues `network.purchase_clarification` to each active owner;
  logs `purchase.clarification_requested`. `409 no_recipients` when there is none.
- `409 already_reviewed` `{ by, at }` when the state no longer allows it. `409 purchase_cancelled`.

### `POST codes/lookup` `{ code: string }` → `{ codeId: string, code: string }`

`404 not_found` when no code matches. The typed code never goes in a URL.

### `GET missing-reports?status=pending|reviewed&page=&includeDemo=` → `Page<MissingReportRow>`

```ts
MissingReportRow = {
  id: string;
  business: BusinessRef;
  purchaseDate: string;
  approxAmountCrc: number;
  note: string | null;           // the guest's
  code: MaskedCode;
  property: { id: string; name: string } | null;   // through the code's stay; null once the stay is gone
  createdAt: string;
  review: { by: string | null; at: string; note: string } | null;
}
```

Pending oldest first; reviewed newest review first.

### `POST missing-reports/:reportId/review` `{ note: string }` (1–500) → `MissingReportRow`

`409 already_reviewed`. Logs `missing_report.reviewed`.

## Email: `network.purchase_clarification`

To each active owner access of the business, in the access's language (Spanish by default).

- Subject: «Guidesk: una pregunta sobre una compra del <fecha>» / "Guidesk: a question about a
  purchase on <date>".
- Body: the business's name, the date and time, the amount, the masked code, staff's question, and
  «Responde a <contact>» when `PLAN_CONTACT_EMAIL` is set.
