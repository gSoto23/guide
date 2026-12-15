# Contract: staff corrections and reversals (033b)

All routes are under `/api/v1/admin`, staff only (`@AdminRoute()`: the not-found answer for anyone
else), `Cache-Control: no-store`. Writes need a passkey step-up in the last 10 minutes
(`@AdminStepUp()`: 403 `step_up_required` otherwise). Zod schemas live in
`packages/contracts/src/admin-audit.ts`.

## Purchases

### `POST purchases/:purchaseId/correct` (step-up)

Body (`purchaseCorrectionSchema`):

```ts
{ totalCrc: number /* integer 1..5 000 000 */; expectedTotalCrc: number; reason: string /* 1..500, trimmed */ }
```

200 → `AuditPurchaseDetail` (below), after the change.

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | no such purchase |
| 409 | `purchase_cancelled` | the purchase is cancelled |
| 409 | `total_changed` | `expectedTotalCrc` is not the current total; `details.totalCrc` is the current one |
| 422 | `same_total` | `totalCrc` equals the current total |
| 422 | `validation_failed` | body out of range |

### `POST purchases/:purchaseId/cancel` (step-up)

Body (`purchaseCancellationSchema`): `{ expectedTotalCrc: number; reason: string }`. 200 →
`AuditPurchaseDetail`. Errors as above, without `same_total`.

### `GET purchases/:purchaseId` (033a, extended)

`AuditPurchaseDetail` gains:

```ts
{
  /**
   * Guidesk's and the host's rates, in basis points, for the correction preview: each share is
   * rounded on its own, as the database does, so the preview matches the saved commission.
   */
  commissionRates: { guideskBp: number; hostBp: number };
  /** Staff's changes, newest first. */
  staffChanges: Array<{
    kind: "correction" | "cancellation";
    totalBeforeCrc: number;
    totalAfterCrc: number | null;
    reason: string;
    by: string | null;
    at: string;
  }>;
}
```

## Redemptions

### `GET redemptions`

Query (`auditRedemptionsQuerySchema`): `month?` (`YYYY-MM`, default the current Costa Rica
month), `businessId?`, `codeId?` (spans every month and shows the code in full), `page?`,
`includeDemo?`.

200 → `AuditPage<AuditRedemptionRow>` (the 033a page with `counts`), newest first, 50 per page:

```ts
interface AuditRedemptionRow {
  id: string;
  business: AuditBusinessRef;
  code: { codeId: string | null; masked: string };
  points: number;
  createdAt: string;
  reversed: boolean;
}
```

### `GET redemptions/:redemptionId`

200 → `AuditRedemptionDetail`:

```ts
interface AuditRedemptionDetail extends AuditRedemptionRow {
  items: Array<{ name: string; points: number }>;
  reversal: { reason: string; by: string | null; at: string } | null;
  businessContact: boolean;
}
```

The agreed cost is not shown (founder decision 2026-12-10: Estado shows no amount for
redemptions; staff see costs in Cobros).

### `POST redemptions/:redemptionId/reverse` (step-up)

Body (`redemptionReversalSchema`): `{ reason: string }`. 200 → `AuditRedemptionDetail`.

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | no such redemption |
| 409 | `already_reversed` | reversed before; `details.by`, `details.at` |

## Side effects of every write

- One row in `purchase_staff_change` or `redemption_reversal`.
- One `admin_action`: `purchase.corrected`, `purchase.cancelled` or `redemption.reversed`, with
  before, after and the reason.
- After commit, one email per active owner access: `network.purchase_corrected`,
  `network.purchase_cancelled` or `network.redemption_reversed`.

## Provider and guest reads (extended)

- `GET /api/v1/provider/statement` (`ProviderStatement`) gains:

  ```ts
  reversals: Array<{ redemptionId: string; createdAt: string; points: number; madeMonth: string }>;
  ```

- `GET /api/v1/guest/benefits/me`: `PointsEntryView.kind` gains `"reversal"`, with the shop's name.
