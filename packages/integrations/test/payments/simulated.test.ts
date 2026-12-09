import { describe, expect, it } from "vitest";
import {
  createPaymentAdapter,
  SIGNATURE_HEADER,
  SimulatedPaymentAdapter,
  simulatedFee,
} from "../../src/index.js";

/**
 * The simulated provider (feature 013 T003), kept for plan billing (spec 034; spec 025 research
 * R7): signed checkout tokens and checkout events, never trusted unsigned.
 */
const adapter = createPaymentAdapter("simulated", {
  secret: "test-secret-".padEnd(48, "x"),
  pagesUrl: "http://localhost:3000/",
}) as SimulatedPaymentAdapter;

describe("simulated payment adapter", () => {
  it("creates a checkout page URL with a signed token", async () => {
    const checkout = await adapter.createCheckout({
      orderId: "order-1",
      amountMinor: 8500,
      currency: "USD",
      description: "Plan Pro",
      returnUrl: "http://localhost:3000/es/settings/plan",
      expiresAt: new Date("2026-11-19T13:00:00Z"),
    });
    expect(checkout.checkoutUrl).toMatch(
      /^http:\/\/localhost:3000\/api\/v1\/simulated-provider\/checkout\?token=/,
    );
    const token = new URL(checkout.checkoutUrl).searchParams.get("token")!;
    expect(adapter.readToken(token)).toMatchObject({
      kind: "checkout",
      orderId: "order-1",
      amountMinor: 8500,
      providerReference: checkout.providerReference,
    });
    const [body] = token.split(".");
    expect(adapter.readToken(`${body}.forged`)).toBeNull();
  });

  it("verifies signed checkout events and refuses tampered, unsigned, or other ones", () => {
    const { body, headers } = adapter.signEvent({
      type: "payment.succeeded",
      eventId: "evt-1",
      orderId: "order-1",
      providerReference: "sim_1",
      amountMinor: 8500,
      currency: "USD",
      providerFeeMinor: simulatedFee(8500, "USD"),
    });
    const parsed = JSON.parse(JSON.stringify(body)) as unknown;
    expect(adapter.verifyEvent(parsed, headers)).toMatchObject({ type: "payment.succeeded" });
    expect(adapter.verifyEvent({ ...body, amountMinor: 1 }, headers)).toBeNull();
    expect(adapter.verifyEvent(body, {})).toBeNull();
    const other = createPaymentAdapter("simulated", {
      secret: "another-secret-".padEnd(48, "y"),
      pagesUrl: "http://localhost:3000",
    })!;
    expect(other.verifyEvent(parsed, headers)).toBeNull();
    expect(headers[SIGNATURE_HEADER]).toBeTruthy();
    const failed = adapter.signEvent({
      type: "payment.failed",
      eventId: "evt-2",
      orderId: "order-1",
      providerReference: "sim_1",
    });
    expect(adapter.verifyEvent(failed.body, failed.headers)).toMatchObject({
      type: "payment.failed",
    });
    // A signed event of a type the port no longer has (refunds, disputes, payouts) is refused.
    const refund = { type: "refund.succeeded", eventId: "evt-3", orderId: "order-1" };
    const signed = adapter.signEvent(refund as unknown as Parameters<typeof adapter.signEvent>[0]);
    expect(adapter.verifyEvent(signed.body, signed.headers)).toBeNull();
  });

  it("charges an illustrative card fee; off has no adapter", () => {
    expect(simulatedFee(8500, "USD")).toBe(387);
    expect(simulatedFee(1_000_000, "CRC")).toBe(57_000);
    expect(createPaymentAdapter("off", { secret: "x", pagesUrl: "http://x" })).toBeNull();
    expect(() => createPaymentAdapter("tilopay", { secret: "x", pagesUrl: "http://x" })).toThrow();
  });
});
