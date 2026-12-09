import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Checkout, CheckoutInput, PaymentEvent, PaymentPort } from "./port.js";

/**
 * A stateless stand-in for the provider (feature 013 research R1), for development and tests only:
 * the hosted checkout page is reached through a signed token, and it emits signed events that go
 * through the same verification as a real provider's. Never used in production (AC-SEC-007). The
 * page itself returns with plan billing (spec 034).
 */
export const SIGNATURE_HEADER = "x-guidesk-signature";

const CHECKOUT_EVENTS: ReadonlySet<string> = new Set<PaymentEvent["type"]>([
  "payment.succeeded",
  "payment.failed",
]);

export interface CheckoutToken {
  kind: "checkout";
  orderId: string;
  providerReference: string;
  amountMinor: number;
  currency: string;
  description: string;
  returnUrl: string;
  expiresAt: string;
}

/**
 * Tilopay's card fee as the founder reported it on 2026-11-19 (OQ-37): 4.2% plus 0.30 USD. The CRC
 * fixed part (150 CRC) is illustrative until Tilopay confirms it.
 */
export function simulatedFee(amountMinor: number, currency: string): number {
  const fixed = currency === "CRC" ? 15_000 : 30;
  return Math.round(amountMinor * 0.042) + fixed;
}

export class SimulatedPaymentAdapter implements PaymentPort {
  readonly provider = "simulated" as const;

  /**
   * @param key signing key (derived from a deployment secret, never a literal)
   * @param pagesUrl the public origin that serves `/api/v1/simulated-provider/*`
   */
  constructor(
    private readonly key: Buffer,
    private readonly pagesUrl: string,
  ) {}

  private sign(text: string): string {
    return createHmac("sha256", this.key).update(text).digest("base64url");
  }

  private matches(text: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(text));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  /** `<payload>.<signature>`, both base64url. */
  token(payload: CheckoutToken): string {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${body}.${this.sign(body)}`;
  }

  readToken(token: string): CheckoutToken | null {
    const [body, signature] = token.split(".");
    if (!body || !signature || !this.matches(body, signature)) return null;
    try {
      return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CheckoutToken;
    } catch {
      return null;
    }
  }

  async createCheckout(input: CheckoutInput): Promise<Checkout> {
    const providerReference = `sim_${randomUUID()}`;
    const token = this.token({
      kind: "checkout",
      orderId: input.orderId,
      providerReference,
      amountMinor: input.amountMinor,
      currency: input.currency,
      description: input.description,
      returnUrl: input.returnUrl,
      expiresAt: input.expiresAt.toISOString(),
    });
    return {
      providerReference,
      checkoutUrl: `${this.pagesUrl}/api/v1/simulated-provider/checkout?token=${token}`,
    };
  }

  /** The body and header a simulated page sends for an event. */
  signEvent(event: PaymentEvent): { body: PaymentEvent; headers: Record<string, string> } {
    return { body: event, headers: { [SIGNATURE_HEADER]: this.sign(JSON.stringify(event)) } };
  }

  verifyEvent(
    payload: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): PaymentEvent | null {
    const signature = headers[SIGNATURE_HEADER];
    if (typeof signature !== "string" || !payload || typeof payload !== "object") return null;
    if (!this.matches(JSON.stringify(payload), signature)) return null;
    const event = payload as PaymentEvent;
    return CHECKOUT_EVENTS.has(event.type) && typeof event.eventId === "string" ? event : null;
  }
}
