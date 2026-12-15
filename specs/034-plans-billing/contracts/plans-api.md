# Contract: plans (034a)

Amounts are integer USD cents. Plans are `free`, `pro`, `business`.

## GET /v1/workspaces/:workspaceId/plan

Capability `workspace.settings` (owners and admins); others get 403 as today.

```ts
interface PlanSummary {
  workspaceId: string;
  /** When staff last changed plans, prices or the cap; null when never. */
  changedAt: string | null;
  /** Active houses, oldest first. */
  properties: { id: string; name: string; plan: Plan; priceCents: number }[];
  mix: { free: number; pro: number; business: number };
  prices: { proCents: number; businessCents: number; volume: boolean };
  totalCents: number;
  /** Free houses: at most 2 active. */
  free: { used: number; limit: number };
  /** The plan of houses added after the Free ones; null when none can be added. */
  extraPropertyPlan: "pro" | "business" | null;
  aiReplies: {
    limit: number;
    used: number;
    source: "plan" | "custom";
    monthStart: string;
    resetsAt: string;
  };
  topUps: { balance: number; items: PlanTopUp[] };
  contactEmail: string | null;
}
```

## GET /v1/workspaces/:workspaceId/properties/limits

Unchanged shape `{ limit: number | null; used: number }`, now about Free houses: `used` is the
active Free houses, `limit` is 2, or null when the account has an extra-house plan. The derived
daily limits are sized by 2 houses on a Free-only account, else by the active houses plus 2.

## Problems

- `plan_limit_reached` (409, `{ limit, used }`): a creation, import or restore that needs a third
  active Free house and the account has no extra-house plan.
- `free_limit_reached` (409): an A7 save that would leave more than 2 active Free houses.
- `seat_limit_reached`: removed.

## GET /v1/admin/accounts

`AccountListItem` replaces `plan` with `mix: { free, pro, business }`; `replies` and `status` stay.

## GET /v1/admin/accounts/:workspaceId

```ts
interface AccountDetail extends AccountListItem {
  /** Every house, active first (oldest first), then removed. */
  houses: { id: string; name: string; plan: Plan; status: "active" | "removed" }[];
  custom: { aiReplies: number | null };
  prices: { proCents: number | null; businessCents: number | null };
  extraPropertyPlan: "pro" | "business" | null;
  limits: { aiReplies: number };
  totalCents: number;
  topUps: AccountTopUp[];
  planNote: string | null;
  changedAt: string | null;
}
```

## PUT /v1/admin/accounts/:workspaceId/plan

Staff, passkey step-up within 10 minutes.

```ts
{
  properties: { propertyId: string; plan: Plan }[]; // 0 to 200, the houses to change
  aiReplies: number | null;                         // 1 to 1 000 000, null = by plans
  proPriceCents: number | null;                     // 0 to 100 000, null = list price
  businessPriceCents: number | null;
  extraPropertyPlan: "pro" | "business" | null;
  note: string;                                     // 1 to 200
  expectedChangedAt: string | null;                 // the account's changedAt the page saw
}
```

200 → `AccountDetail`. 404 unknown account or a house of another account; 409 `plan_changed`
(stale page); 409 `free_limit_reached`; 422 invalid body. A save writes one `admin_action`
(`account.plan_changed`, before and after: the changed houses' plans, the cap, both prices and the
extra-house plan; the note after) and one `workspace.plan_changed` security event with the mix,
the cap (`"plan"` when by plans) and the extra-house plan (`"none"` when none).
