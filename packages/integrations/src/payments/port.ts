/**
 * The payment gateway for the plans' monthly charge (spec 034b; ADR-0007). The card is typed only on
 * the gateway's page: Guidesk keeps a token, the brand and the last four digits, and charges the
 * token. Amounts are integer cents.
 */
export type PaymentProvider = "simulated" | "tilopay";

export interface SavedCard {
  /** Restricted: encrypt it before it is stored, and never log it. */
  token: string;
  brand: string;
  last4: string;
  /** `YYYY-MM`, when the gateway gives it. */
  expiresMonth: string | null;
}

export type CardSaveResult =
  | { status: "saved"; card: SavedCard }
  | { status: "failed" }
  /** The answer could not be verified: never treated as saved. */
  | { status: "unconfirmed" };

export type OrderStatus =
  | { status: "paid"; reference: string; amountCents: number; currency: string }
  | { status: "declined"; code: string | null }
  /** The gateway has no such order: the same number can be sent. */
  | { status: "not_found" }
  /** No readable answer: neither paid nor declined, ask again later. */
  | { status: "unknown" };

export interface CardSaveInput {
  saveId: string;
  /** Where the gateway returns the browser; its answer comes in the query. */
  returnUrl: string;
  email: string;
  name: string;
  locale: "es" | "en";
}

export interface CardCharge {
  orderNumber: string;
  amountCents: number;
  currency: "USD";
  token: string;
  /** The email the card was saved with. */
  email: string;
}

export interface PaymentPort {
  readonly provider: PaymentProvider;
  /** Opens a card save and gives the gateway page's address. Throws when the gateway refuses. */
  startCardSave(input: CardSaveInput): Promise<{ url: string }>;
  /** Reads what the browser brought back for this save, and trusts only what it can verify. */
  confirmCardSave(saveId: string, query: Record<string, string>): Promise<CardSaveResult>;
  /** Deletes a token at the gateway. Throws when it was not deleted. */
  deleteCard(card: { token: string; email: string }): Promise<void>;
  /**
   * Sends a charge. Its answer is never the result: `orderStatus` is. It throws only when nothing
   * was sent; after a timeout it returns, because the order may exist.
   */
  chargeCard(charge: CardCharge): Promise<void>;
  orderStatus(orderNumber: string): Promise<OrderStatus>;
}

/** A gateway problem, described by codes only: never a body, a token or a credential. */
export class PaymentGatewayError extends Error {
  constructor(
    readonly operation: string,
    detail: string,
  ) {
    super(`Payment gateway: ${operation} failed (${detail})`);
    this.name = "PaymentGatewayError";
  }
}
