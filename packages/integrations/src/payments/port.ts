/**
 * The payment provider (feature 013 research R1; ADR-0007), kept for plan billing (spec 034; spec
 * 025 research R7). Checkout happens on the provider's hosted page; Guidesk never sees card data.
 * Amounts are integer minor units.
 */
export type PaymentProvider = "simulated" | "tilopay";

export interface CheckoutInput {
  /** Guidesk's order ID, sent back in the provider's events. */
  orderId: string;
  amountMinor: number;
  currency: string;
  /** Plain text for the provider's page. */
  description: string;
  returnUrl: string;
  expiresAt: Date;
}

export interface Checkout {
  providerReference: string;
  checkoutUrl: string;
}

/** A verified checkout event from the provider. */
export type PaymentEvent =
  | {
      type: "payment.succeeded";
      eventId: string;
      orderId: string;
      providerReference: string;
      amountMinor: number;
      currency: string;
      providerFeeMinor: number;
    }
  | { type: "payment.failed"; eventId: string; orderId: string; providerReference: string };

export interface PaymentPort {
  readonly provider: PaymentProvider;
  createCheckout(input: CheckoutInput): Promise<Checkout>;
  /** Verifies an event's signature and shape; null when it can't be trusted (AC-SEC-001). */
  verifyEvent(
    payload: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): PaymentEvent | null;
}
