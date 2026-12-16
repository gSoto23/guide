import { beforeEach, describe, expect, it } from "vitest";
import {
  SimulatedPaymentAdapter,
  type SimulatedCard,
  type SimulatedGatewayStore,
  type SimulatedOrder,
} from "../../src/index.js";
import { describesAPaymentGateway } from "./contract.js";

/** The simulated gateway (spec 034b FR-026, research R3). */
const SAVE_ID = "0198d3f2-1111-7abc-8def-0123456789ab";
const OTHER_SAVE = "0198d3f2-2222-7abc-8def-0123456789ab";
const RETURN_URL = "http://localhost:3000/api/v1/billing/card-return/x";

class MemoryStore implements SimulatedGatewayStore {
  readonly orders = new Map<string, SimulatedOrder>();
  async add(order: SimulatedOrder): Promise<boolean> {
    if (this.orders.has(order.orderNumber)) return false;
    this.orders.set(order.orderNumber, order);
    return true;
  }
  async find(orderNumber: string): Promise<SimulatedOrder | null> {
    return this.orders.get(orderNumber) ?? null;
  }
}

let now = new Date("2027-03-01T14:00:00Z");
let store: MemoryStore;
let port: SimulatedPaymentAdapter;

beforeEach(() => {
  now = new Date("2027-03-01T14:00:00Z");
  store = new MemoryStore();
  port = new SimulatedPaymentAdapter(
    Buffer.alloc(32, 7),
    "http://localhost:3000",
    store,
    () => now,
  );
});

async function openPage(saveId = SAVE_ID) {
  const { url } = await port.startCardSave({
    saveId,
    returnUrl: RETURN_URL,
    email: "owner@example.test",
    name: "Ana Prueba",
    locale: "es",
  });
  return port.readPage(new URL(url).searchParams.get("session")!);
}

async function returned(card: SimulatedCard | null, saveId = SAVE_ID) {
  const page = await openPage(saveId);
  const url = new URL(port.finishPage(page!, card));
  return Object.fromEntries(url.searchParams);
}

describe("simulated payment gateway", () => {
  describesAPaymentGateway(() => ({
    port,
    approved: `sim_approved_${"0".repeat(24)}`,
    declined: `sim_declined_${"0".repeat(24)}`,
    failedReturn: (_saveId, pageUrl) => {
      const page = port.readPage(new URL(pageUrl).searchParams.get("session")!);
      return Object.fromEntries(new URL(port.finishPage(page!, null)).searchParams);
    },
  }));

  it("saves the chosen test card for its own save only", async () => {
    const query = await returned("approved");
    const result = await port.confirmCardSave(SAVE_ID, query);
    expect(result).toMatchObject({
      status: "saved",
      card: { brand: "Visa", last4: "4242", expiresMonth: "2030-12" },
    });
    // The same answer for another save is a replay (AC-SEC-001).
    expect(await port.confirmCardSave(OTHER_SAVE, query)).toEqual({ status: "unconfirmed" });
  });

  it("refuses an altered answer", async () => {
    const query = await returned("approved");
    for (const changed of [
      { ...query, last4: "1111" },
      { ...query, token: `sim_approved_${"f".repeat(24)}` },
      { ...query, extra: "1" },
      { ...query, signature: "" },
    ]) {
      expect(await port.confirmCardSave(SAVE_ID, changed)).toEqual({ status: "unconfirmed" });
    }
    const cancelled = await returned(null);
    expect(await port.confirmCardSave(SAVE_ID, { ...cancelled, result: "saved" })).toEqual({
      status: "unconfirmed",
    });
  });

  it("refuses a forged or expired page", async () => {
    const { url } = await port.startCardSave({
      saveId: SAVE_ID,
      returnUrl: RETURN_URL,
      email: "owner@example.test",
      name: "Ana",
      locale: "en",
    });
    const session = new URL(url).searchParams.get("session")!;
    expect(port.readPage(session)).toMatchObject({ saveId: SAVE_ID, locale: "en" });
    const [body] = session.split(".");
    expect(port.readPage(`${body}.forged`)).toBeNull();
    expect(port.readPage("nonsense")).toBeNull();
    expect(port.readPage(`${session}."><b>`)).toBeNull();
    now = new Date(now.getTime() + 31 * 60_000);
    expect(port.readPage(session)).toBeNull();
  });

  it("keeps the first order when a number is sent twice", async () => {
    const order = {
      orderNumber: "GD-202603-X-1",
      currency: "USD" as const,
      token: `sim_approved_${"0".repeat(24)}`,
      email: "owner@example.test",
    };
    await port.chargeCard({ ...order, amountCents: 500 });
    await port.chargeCard({ ...order, amountCents: 900 });
    expect(store.orders.size).toBe(1);
    expect(await port.orderStatus("GD-202603-X-1")).toMatchObject({ amountCents: 500 });
  });

  it("does not answer about the third card's orders for half an hour", async () => {
    await port.chargeCard({
      orderNumber: "GD-202603-Y-1",
      amountCents: 500,
      currency: "USD",
      token: `sim_no_answer_${"0".repeat(24)}`,
      email: "owner@example.test",
    });
    expect(await port.orderStatus("GD-202603-Y-1")).toEqual({ status: "unknown" });
    now = new Date(now.getTime() + 30 * 60_000);
    expect(await port.orderStatus("GD-202603-Y-1")).toMatchObject({ status: "paid" });
  });
});
