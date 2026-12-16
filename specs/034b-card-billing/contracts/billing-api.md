# Contract: billing API

Amounts are integer USD cents; months are `YYYY-MM`. SU = a sign-in within the last 10 minutes.

## Host

### GET /v1/workspaces/:workspaceId/plan

As in 034a (owners and admins), plus:

```ts
interface PlanSummary {
  // …034a
  aiReplies: { source: "plan" | "custom" | "payment_failed" /* … */ };
  billing: {
    /** The first month Guidesk charges, or null while the pilot is free. */
    firstMonth: string | null;
    card: { brand: string; last4: string; expiresMonth: string | null } | null;
    /** True for the owner, who alone manages the card and the plans. */
    canManage: boolean;
    /** True when the card can be removed: no paid house and nothing owed (B4). */
    canRemoveCard: boolean;
    /** This month's days so far, and the rest of the month as the houses are now. */
    estimate: { month: string; totalCents: number };
    /** Unpaid charges, oldest first. */
    open: {
      month: string;
      totalCents: number;
      state: "scheduled" | "sent" | "declined" | "failed";
      reason: "card" | "no_card" | null;
      nextAttemptOn: string | null;
    }[];
  };
}
```

### POST /v1/workspaces/:workspaceId/billing/card-saves

`workspace.billing`, SU. Body `{ locale: "es" | "en" }`. Returns `{ url }`.
Limits: 5 a day per account and 10 per user; over them `429 rate_limited` and a security event.
`503 payments_unavailable` when the gateway refuses or does not answer. An unknown field or value is
`422 validation_failed`, here and on every route below.

### GET /v1/billing/card-return/:saveId

The gateway returns the browser here. It needs the session of the member who started it, still the
owner. Always answers `303` to the portal's `/settings/plan?card=saved` or `?card=failed` (the portal
adds the reader's language and then cleans the address), with
`Cache-Control: no-store` and `Referrer-Policy: no-referrer`. A used, expired or unknown ID, another
member, and an unverified answer all give `failed`, and change nothing.

A saved card replaces the earlier one, and the worker tries any `declined` or `failed` charge with it
at once.

### DELETE /v1/workspaces/:workspaceId/billing/card

`workspace.billing`, SU. `204`; `404` with no card. `409 card_in_use` while the account has a paid
house, an unpaid charge, or days of this month or the last one still to be charged.

### PUT /v1/workspaces/:workspaceId/properties/:propertyId/plan

`workspace.billing`, SU. Body `{ plan }`. Returns the `PlanSummary`.

- `409 card_required`: Pro or Business without a card.
- `409 plan_limit_reached` with `{ limit, used }`: a third Free house.
- `404`: not an active house of the account.

### POST /v1/workspaces/:workspaceId/properties

Gains an optional `plan`. Only the owner with a card may send it (`403 forbidden` for an admin,
`409 card_required` without a card). Without it, the 034a rule.

### GET /v1/workspaces/:workspaceId/properties/limits

Gains `choosePlan: boolean`: the caller is the owner and has a card, so they
pick the plan of a house they create one at a time. `limit` keeps its 034a meaning, which a file of
houses still follows.

## Admin (staff)

### GET /v1/admin/accounts

Gains the query `status=card_failed` and the statuses `card_failed` («Tarjeta falló») and `no_card`
(«Sin tarjeta»), after `demo` and before `at_cap`. Since 2026-12-15 (V1, FD 39) the query also takes
`status=at_cap`, the accounts that read «Llegó al tope».

### GET /v1/admin/accounts/:workspaceId

Gains:

```ts
billing: {
  card: { brand: string; last4: string } | null;
  charges: {
    id: string;
    month: string;
    totalCents: number;
    state: "scheduled" | "sent" | "declined" | "failed" | "paid" | "waived";
    reason: "card" | "no_card" | null;
    attempts: number;
    nextAttemptOn: string | null;
    reference: string | null;
  }[]; // newest first, at most 24
}
```

### POST /v1/admin/accounts/:workspaceId/charges/:chargeId/retry and /waive

Passkey step-up. Body `{ note }` (1 to 200). Returns the account. `409 charge_not_open` when it is
paid, waived or waiting for an answer. Admin log: `charge.retried`, `charge.waived`.

### GET and PUT /v1/admin/billing-start

`{ firstMonth: string | null, setAt: string | null, earliestMonth: string }`. PUT: passkey step-up,
body `{ firstMonth: string | null, note }`. `422 month_too_soon` under 30 days. Admin log:
`setting.billing_start_changed`.

## Simulated gateway (simulated mode only)

`GET /v1/simulated-provider/card`: the hosted page, with a link for each test card and «Cancelar».
Each link comes back to the same address with the choice, and from there to the signed return. `404`
in any other mode.

## Security events

| Type | Metadata |
|---|---|
| `billing.card_added` | `brand`, `replaced` |
| `billing.card_removed` | `reason` |
| `billing.card_save_refused` | `reason` (`limit`, `unconfirmed`, `expired`, `member`) |
| `billing.charge_changed` | `month`, `to`, `cause` |
| `property.plan_changed` | `from`, `to` |

## Worker queues

| Queue | Runs | Payload |
|---|---|---|
| `billing.tick` | hourly at :25 | none |
| `billing.charge` | per charge, one at a time; the tick queues again what is still due | `{ chargeId }`, plus `cause: "staff"` for a staff retry. Any other try follows from the charge's state |

Both use the money dead-letter queue, which alerts.

## Emails (es and en, to the owner)

`billing.notice`, `billing.declined` (with the next retry's date, or the last one, or no card),
`billing.receipt`. The ownership emails gain a line when a card was on file: the former owner's was
removed, and the new owner is asked to add one.
