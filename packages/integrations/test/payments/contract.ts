import { expect, it } from "vitest";
import type { PaymentPort } from "../../src/index.js";

/**
 * What every payment gateway adapter must do (spec 034b FR-025, contracts/payments-port.md). Each
 * adapter's test gives a gateway it can talk to.
 */
export interface PaymentHarness {
  port: PaymentPort;
  /** Tokens of a card the gateway approves and of one it declines. */
  approved: string;
  declined: string;
  /** The query the gateway returns after a save the person cancelled or that failed. */
  failedReturn(saveId: string, pageUrl: string): Record<string, string>;
}

const SAVE_ID = "0198d3f2-1111-7abc-8def-0123456789ab";

export function describesAPaymentGateway(harness: () => PaymentHarness): void {
  const charge = (token: string, orderNumber: string) => ({
    orderNumber,
    amountCents: 823,
    currency: "USD" as const,
    token,
    email: "owner@example.test",
  });

  it("opens its own page for a card save, and saves nothing when that fails", async () => {
    const { port, failedReturn } = harness();
    const { url } = await port.startCardSave({
      saveId: SAVE_ID,
      returnUrl: "https://app.example.test/return",
      email: "owner@example.test",
      name: "Ana Prueba",
      locale: "es",
    });
    expect(new URL(url).protocol).toMatch(/^https?:$/);
    expect(await port.confirmCardSave(SAVE_ID, failedReturn(SAVE_ID, url))).toEqual({
      status: "failed",
    });
  });

  it("never saves a card from an answer it cannot verify", async () => {
    const { port } = harness();
    for (const query of [
      {},
      { code: "1", token: "forged", brand: "VISA", "last-digits": "4242", OrderHash: "00" },
      { result: "saved", token: "forged", brand: "Visa", last4: "4242", signature: "00" },
    ] as Record<string, string>[]) {
      const result = await port.confirmCardSave(SAVE_ID, query);
      expect(result.status).not.toBe("saved");
    }
  });

  it("reads a paid order with its amount and currency", async () => {
    const { port, approved } = harness();
    expect(await port.orderStatus("GD-202603-PAID-1")).toEqual({ status: "not_found" });
    await port.chargeCard(charge(approved, "GD-202603-PAID-1"));
    expect(await port.orderStatus("GD-202603-PAID-1")).toEqual({
      status: "paid",
      reference: expect.any(String),
      amountCents: 823,
      currency: "USD",
    });
  });

  it("reads a declined order with its code", async () => {
    const { port, declined } = harness();
    await port.chargeCard(charge(declined, "GD-202603-DECLINED-1"));
    expect(await port.orderStatus("GD-202603-DECLINED-1")).toEqual({
      status: "declined",
      code: "51",
    });
  });

  it("deletes a card", async () => {
    const { port, approved } = harness();
    await expect(
      port.deleteCard({ token: approved, email: "owner@example.test" }),
    ).resolves.toBeUndefined();
  });
}
