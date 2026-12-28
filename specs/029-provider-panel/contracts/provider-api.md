# Contract: provider API (`/v1/provider`)

Shapes are zod schemas in `packages/contracts/src/provider.ts`, shared by the API and the portal.
Every route needs a signed-in session (the global session guard). Routes under
`/v1/provider/businesses/:businessId` also need a not-removed access of the caller at that business
(the RLS interceptor, R1); otherwise `404 not_found` (never `403`, so a business's existence does not
leak). Responses with purchase, statement or photo data send `Cache-Control: no-store`. Errors use
the API's problem format `{ type, title, status, code, fields? }`.

## Caller

### `GET /v1/provider/me`

Turns the caller's pending accesses active and stamps `last_seen_at` (at most hourly).

```ts
200 {
  accesses: Array<{
    accessId: string; businessId: string; businessName: string;
    category: BusinessCategory; zoneName: string | null; country: string;
    role: "owner" | "cashier"; businessStatus: "active" | "warned" | "out";
    welcomed: boolean;
  }>;
  contactEmail: string | null;   // Guidesk's contact for FR-037 (PLAN_CONTACT_EMAIL); as built
}
```

An empty list is a normal answer (the portal shows «Tu correo no tiene acceso a un comercio»).

### `POST /v1/sign-in-entry`

Outside `/v1/provider`, and the one route here that needs no session (tasks F3 and F5). The sign-in
form calls it on submit, before it asks for the code or goes to Google. The origin hook refuses
another site's origin with `403`.

```ts
body { entry: "provider" | "host" }   // signInEntrySchema, strict; anything else is 422
204   // Set-Cookie guidesk.provider=1 (provider, Max-Age 900) or guidesk.provider= (host, Max-Age 0);
      // HttpOnly, SameSite=Lax, Path=/api/auth, Secure on https
```

The sign-up hook gives no host workspace to a new account whose sign-up carries the mark, and the
auth route clears it on the response that completes the sign-in.

## Business

### `GET /v1/provider/businesses/:businessId`

```ts
200 {
  businessId: string; name: string; category: BusinessCategory; zoneName: string | null;
  country: string; status: "active" | "warned" | "out"; role: "owner" | "cashier";
  // The guest's offer only: no commission rate reaches the panel (founder decision, 2026-12-10).
  offer: { guestDiscountBp: number; conditionEs: string; conditionEn: string | null } | null;
  isShop: boolean;          // has at least one active souvenir
  lock: { until: string | null; scope: "access" | "business"; staff: boolean } | null;
  timeZone: string;
}
```

### `POST /v1/provider/businesses/:businessId/welcome`

Sets `welcomed_at`. `204`.

## Validation

### `POST /v1/provider/businesses/:businessId/validations`

```ts
body { code: string }       // 1–40 characters; whole code or the 8 symbols
201 ValidationView
429 { code: "rate_limited", retryAfterSeconds } | { code: "access_locked", until }
  | { code: "business_paused", until: string | null }   // null = until staff lift it
409 { code: "business_out" }
```

### `GET /v1/provider/businesses/:businessId/validations/:validationId`

`200 ValidationView` (for reloads; only the business's own validations).

```ts
type ValidationView = {
  validationId: string; createdAt: string;
  result: "valid" | "expired" | "not_yet_valid" | "other_country" | "revoked" | "unknown";
                                  // not_yet_valid: only on validations recorded before 2026-12-27
  code: string | null;            // normalised code; null when unknown
  validUntil: string | null;      // last valid day (date), valid only
  lastDay: string | null;         // expired only
  place: { zoneName: string | null; country: string } | null;   // valid only
  offer: OfferView | null;        // valid only
  balance: number | null;         // valid, at a shop only
  purchase: PurchaseView | null;  // the live purchase of this validation, if any
  redemption: { redemptionId: string; points: number } | null;
  registrableUntil: string | null; // valid only: createdAt + 24 h
};
```

`revoked` and `unknown` are shown the same way («No es válido») in the panel.

*Amended 2026-12-27 (spec 028 FR-003):* a code is valid from its creation to the end of checkout +
30, so a new validation is never `not_yet_valid`, and `firstDay` («Vale desde el …: todavía sin
descuento») is removed from the view. A validation recorded before then still reads back with
`not_yet_valid`, shown as «No es válido» with «No válido aún» and no date.

## Invoice photos

### `POST /v1/provider/businesses/:businessId/invoice-photos`

```ts
body { validationId: string; contentType: "image/jpeg" | "image/webp"; size: number /* 1..1048576 */ }
201 { photoId: string; upload: { url: string; fields: Record<string, string>; expiresAt: string } }
409 { code: "validation_not_valid" }
429 { code: "rate_limited", retryAfterSeconds: number }
```

The link needs a valid validation of the business; its age is the purchase's to judge, by the
device time of a kept purchase (FR-015): a queue sent more than 24 hours after the validation asks
for a new link on each send, and a correction may bring a new photo. At most 60 links per access in
10 minutes, counted apart from the purchase and redemption writes (SEC-24).

## Purchases

### `POST /v1/provider/businesses/:businessId/purchases`

```ts
body {
  validationId: string; sendId: string; photoId: string;
  totalCrc: number;               // integer 1..5_000_000
  latitude: number; longitude: number; accuracyM: number;   // required (C18)
  deviceTime: string;             // ISO date-time from the phone
}
201 PurchaseView                  // created
200 PurchaseView                  // same validation and sendId: the stored purchase
409 { code: "already_registered" }           // same validation, another sendId
  | { code: "validation_not_valid" | "validation_expired" | "no_offer" | "business_out" }
422 { code: "validation_failed", fields }    // e.g. photo not uploaded, coordinates out of range
```

```ts
type PurchaseView = {
  purchaseId: string; validationId: string; code: string;
  totalCrc: number; guestPaysCrc: number; points: number;   // no commission (2026-12-10)
  deviceTime: string; receivedAt: string;
  correctableUntil: string | null; // receivedAt + 30 min while the caller may correct; else null
  cancelled: boolean; hasInvoice: boolean; registeredByMe: boolean;
};
```

### `PATCH /v1/provider/businesses/:businessId/purchases/:purchaseId`

```ts
body { totalCrc?: number; photoId?: string }   // at least one
200 PurchaseView
409 { code: "correction_closed" | "purchase_cancelled" }
404 when the caller is a Caja who did not register it
```

### `POST /v1/provider/businesses/:businessId/purchases/:purchaseId/cancel`

`200 PurchaseView` (cancelled) · `409 correction_closed | purchase_cancelled`.

### `GET /v1/provider/businesses/:businessId/purchases?day=YYYY-MM-DD`

Defaults to today in the business's time zone. Another day is the Dueño's: a Caja asking for one
gets `404` (FR-035, AC-SEC-002).

```ts
200 {
  day: string;
  purchases: PurchaseView[];                  // live and cancelled, newest first
  pendingValidations: Array<{ validationId: string; code: string; createdAt: string;
                              registrableUntil: string }>;   // valid, no live purchase, < 24 h
  totals: { count: number; salesCrc: number };   // no commission (2026-12-10)
}
```

### `GET /v1/provider/businesses/:businessId/purchases/:purchaseId/invoice`

`302` to a signed media URL (15 minutes), `Cache-Control: no-store`; `404` when the photo is not
ready or the purchase is another business's, and for a Caja when the purchase's device time is
before the running month (a Caja has no Estado and reads today's Compras only, FR-022, FR-035).

## Redemptions

### `GET /v1/provider/businesses/:businessId/souvenirs?validationId=…`

```ts
200 { balance: number; validUntil: string;
      souvenirs: Array<{ souvenirId: string; name: string; points: number; imageUrl: string | null }> }
409 { code: "validation_not_valid" | "validation_expired" | "not_a_shop" }
```

### `POST /v1/provider/businesses/:businessId/redemptions`

```ts
body { validationId: string; souvenirIds: string[] /* 1..20, distinct */ }
201 { redemptionId: string; points: number; balance: number;   // the cost is stored, not sent
      items: Array<{ name: string; points: number }> }
409 { code: "not_enough_points" | "already_redeemed" | "validation_not_valid"
        | "validation_expired" | "souvenir_unavailable" | "not_a_shop" | "business_out" }
```

## Statement

### `GET /v1/provider/businesses/:businessId/statement?month=YYYY-MM`

The Dueño's only (founder decision, 2026-12-10): a Caja gets `404` for every month. Defaults to
the current month.

```ts
200 {
  month: string; current: boolean; computed: true;
  purchases: Array<{ purchaseId: string; deviceTime: string; code: string; totalCrc: number;
                     hasInvoice: boolean }>;
  redemptions: Array<{ redemptionId: string; createdAt: string; points: number }>;
  totals: { count: number; salesCrc: number;
            totalCrc: number };   // stored commissions − credits; negative = Guidesk pays the shop
  contactEmail: string | null;
}
```

No provider answer, for a Dueño or a Caja, carries a commission, a credit, a cost or a commission
rate; Guidesk's split between Guidesk and the host never leaves the server.

### `GET /v1/provider/businesses/:businessId/statement/months` (Dueño only)

`200 { months: Array<{ month: string; count: number; totalCrc: number }> }`
(past months with activity, newest first, at most 24).

## Changed endpoints

- `GET /v1/admin/businesses/:id/accesses` (027): each access adds `status: "pending" | "active"`,
  `activatedAt`, `lastSeenAt`; removed accesses are not listed.
- `DELETE /v1/admin/businesses/:id/accesses/:accessId` (027): sets the access removed instead of
  deleting it (still `204`, still step-up, still `admin_action`).
- `POST /v1/admin/businesses/:id/accesses` (027): an email that was removed is reopened as pending
  (`201`), with no activation, visit or welcome dates.
- `GET /v1/guest/benefits/me` (028): `entries[].businessName` and `entries[].amountCrc` are filled for
  purchases and redemptions; `kind` gains `correction`.

## Role matrix (tested in `provider-access.test.ts`)

| Action | Dueño | Caja | Access of another business | Removed access | Host (no access) | Guest | Staff (no access) |
|---|---|---|---|---|---|---|---|
| me | ✓ | ✓ | ✓ (own) | — (not listed) | ✓ (empty) | 401 | ✓ (empty) |
| business, validate, photos, register, Compras, souvenirs, redeem | ✓ | ✓ | 404 | 404 | 404 | 401 | 404 |
| correct / cancel own purchase | ✓ | ✓ | 404 | 404 | 404 | 401 | 404 |
| correct / cancel another access's purchase | ✓ | 404 | 404 | 404 | 404 | 401 | 404 |
| Compras of another day | ✓ | 404 | 404 | 404 | 404 | 401 | 404 |
| invoice photo, running month | ✓ | ✓ | 404 | 404 | 404 | 401 | 404 |
| invoice photo, before the running month | ✓ | 404 | 404 | 404 | 404 | 401 | 404 |
| statement, current month | ✓ | ✓ | 404 | 404 | 404 | 401 | 404 |
| statement, past months and months list | ✓ | 404 | 404 | 404 | 404 | 401 | 404 |

Staff read the new tables through their own RLS policies (A4, spec 033), not through these routes.
