# Contract: the payments port

`packages/integrations/src/payments/port.ts`. Amounts are integer cents.

```ts
type PaymentProvider = "simulated" | "tilopay";

interface SavedCard {
  token: string;
  brand: string;
  last4: string;
  /** `YYYY-MM`, when the gateway gives it. */
  expiresMonth: string | null;
}

type CardSaveResult =
  | { status: "saved"; card: SavedCard }
  | { status: "failed" }
  /** The gateway's answer could not be verified: treated as not saved. */
  | { status: "unconfirmed" };

type OrderStatus =
  | { status: "paid"; reference: string; amountCents: number; currency: string }
  | { status: "declined"; code: string | null }
  | { status: "not_found" }
  | { status: "unknown" };

interface PaymentPort {
  readonly provider: PaymentProvider;
  startCardSave(input: {
    saveId: string;
    returnUrl: string;
    email: string;
    name: string;
    locale: "es" | "en";
  }): Promise<{ url: string }>;
  confirmCardSave(saveId: string, query: Record<string, string>): Promise<CardSaveResult>;
  deleteCard(card: { token: string; email: string }): Promise<void>;
  /** Sends the charge. Its answer is never used as the result: `orderStatus` is. */
  chargeCard(input: {
    orderNumber: string;
    amountCents: number;
    currency: "USD";
    token: string;
    email: string;
  }): Promise<void>;
  orderStatus(orderNumber: string): Promise<OrderStatus>;
}
```

`startCardSave` and `deleteCard` throw `PaymentGatewayError` when the gateway refuses or does not
answer. `chargeCard` throws it only for a problem before sending (no session with the gateway); a timeout returns, because
the order may exist.

## Selection

The settings are read with the other adapters' in `packages/integrations/src/settings.ts`.

| `PAYMENTS_MODE` | Adapter | Start-up check |
|---|---|---|
| `simulated` (default) | `SimulatedPaymentAdapter` | throws when `STAGE` is `production` |
| `tilopay` | `TilopayAdapter` | throws without `TILOPAY_API_USER`, `TILOPAY_API_PASSWORD` and `TILOPAY_KEY` |

## Mapping for Tilopay (public documentation, read 2026-12-15)

| Port | Tilopay | Mapping |
|---|---|---|
| session | `POST /api/v1/login` | `access_token`, kept until 5 minutes before `expires_in` |
| `startCardSave` | `POST /api/v1/processTokenize` | `redirect`, `key`, `email`, `language`, `firstname`, `lastname`, `token_version: "v2"`; `type` `"100"` gives `url` |
| `confirmCardSave` | the redirect's query | `code` other than `"1"` is `failed`; `"1"` is `unconfirmed` until `OrderHash` can be checked |
| `deleteCard` | `POST /api/v1/user/card-remove` | `type` `"200"` and `status` `1` |
| `chargeCard` | `POST /api/v1/processRecurrentPayment` | `amount` `"8.23"`, `capture: "1"`, `hashVersion: "V2"` |
| `orderStatus` | `POST /api/v1/consult` | the entry with the same `orderNumber`: `code` `"1"` is `paid`; another non-empty `code` is `declined`; an empty list is `not_found`; anything else is `unknown` |

No body, token or credential is logged: only the operation, the HTTP status and the `type`.
