import { beforeEach, describe, expect, it } from "vitest";
import { PaymentGatewayError, TilopayAdapter } from "../../src/index.js";
import { describesAPaymentGateway } from "./contract.js";

/**
 * Tilopay's adapter against the shapes of its public documentation, read on 2026-12-15 (spec 034b
 * FR-027, contracts/payments-port.md). No request leaves this test.
 */
interface Request {
  path: string;
  body: Record<string, string>;
  authorization: string | null;
}

const SETTINGS = { apiUser: "api-user", apiPassword: "api-password", key: "shop-key" };
const CHARGE = {
  orderNumber: "GD-202603-X-1",
  amountCents: 1000,
  currency: "USD" as const,
  token: "token-approved",
  email: "owner@example.test",
};

let requests: Request[];
let orders: Map<string, Record<string, unknown>>;
let answers: Record<string, (request: Request) => Response | Promise<Response>>;
let now: number;
let port: TilopayAdapter;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  requests = [];
  orders = new Map();
  now = Date.parse("2027-03-01T14:00:00Z");
  let sessions = 0;
  answers = {
    login: () =>
      json({ access_token: `s${(sessions += 1)}`, token_type: "bearer", expires_in: 86400 }),
    processTokenize: () => json({ type: "100", url: "https://secure.tilopay.com/pay/abc" }),
    "user/card-remove": () => json({ type: "200", status: 1, message: "Success" }),
    processRecurrentPayment: ({ body }) => {
      if (orders.has(body.orderNumber!)) return json({ type: "400", result: "Duplicada" }, 400);
      const approved = body.card === "token-approved";
      orders.set(body.orderNumber!, {
        id_tilopay: 981,
        orderNumber: body.orderNumber,
        amount: body.amount,
        currency: body.currency,
        code: approved ? "1" : "51",
        response: approved ? "Transacción aprobada" : "Fondos insuficientes",
      });
      return json({ type: "200", response: approved ? "1" : "51", description: "" });
    },
    consult: ({ body }) => {
      const order = orders.get(body.orderNumber!);
      return json({ type: "200", message: "", response: order ? [order] : [] });
    },
  };
  const send = async (address: string | URL | globalThis.Request, init?: RequestInit) => {
    const url = new URL(String(address));
    expect(url.origin).toBe("https://app.tilopay.com");
    const request: Request = {
      path: url.pathname.replace("/api/v1/", ""),
      body: JSON.parse(String(init?.body)) as Record<string, string>,
      authorization: new Headers(init?.headers).get("authorization"),
    };
    requests.push(request);
    return answers[request.path]!(request);
  };
  port = new TilopayAdapter(SETTINGS, send as typeof fetch, () => now);
});

const sent = (path: string) => requests.filter((request) => request.path === path);

describe("Tilopay payment gateway", () => {
  describesAPaymentGateway(() => ({
    port,
    approved: "token-approved",
    declined: "token-declined",
    failedReturn: () => ({ code: "0", description: "Cancelada" }),
  }));

  it("sends an amount as dollars with two decimals", async () => {
    for (const [cents, amount] of [
      [1000, "10.00"],
      [823, "8.23"],
      [5, "0.05"],
      [100_001, "1000.01"],
    ] as const) {
      await port.chargeCard({ ...CHARGE, orderNumber: `GD-${cents}`, amountCents: cents });
      expect(sent("processRecurrentPayment").at(-1)!.body.amount).toBe(amount);
      expect(await port.orderStatus(`GD-${cents}`)).toMatchObject({ amountCents: cents });
    }
  });

  it("keeps its session, opens a new one before it expires and once after a 401", async () => {
    await port.orderStatus("a");
    await port.orderStatus("b");
    expect(sent("login")).toHaveLength(1);
    expect(sent("consult")[0]!.authorization).toBe("bearer s1");
    now += 86_400_000 - 4 * 60_000;
    await port.orderStatus("c");
    expect(sent("login")).toHaveLength(2);
    let refused = 0;
    const consult = answers.consult!;
    answers.consult = (request) =>
      (refused += 1) === 1 ? json({ error: "Unauthorized" }, 401) : consult(request);
    expect(await port.orderStatus("d")).toEqual({ status: "not_found" });
    expect(sent("login")).toHaveLength(3);
    answers.consult = () => json({ error: "Unauthorized" }, 401);
    expect(await port.orderStatus("e")).toEqual({ status: "unknown" });
    expect(sent("login")).toHaveLength(4);
  });

  it("throws before sending when no session opens, so nothing was charged", async () => {
    answers.login = () => json({ error: "Unauthorized" }, 401);
    await expect(port.chargeCard(CHARGE)).rejects.toThrow(PaymentGatewayError);
    expect(sent("processRecurrentPayment")).toHaveLength(0);
  });

  it("returns after a charge that times out or is refused: the status decides", async () => {
    answers.processRecurrentPayment = () => Promise.reject(new Error("timeout"));
    await expect(port.chargeCard(CHARGE)).resolves.toBeUndefined();
    answers.processRecurrentPayment = () => json({ type: "300", result: "Error" });
    await expect(port.chargeCard(CHARGE)).resolves.toBeUndefined();
    expect(await port.orderStatus(CHARGE.orderNumber)).toEqual({ status: "not_found" });
  });

  it("reads anything it does not know as unknown, never as paid or declined", async () => {
    const entry = {
      id_tilopay: 1,
      orderNumber: "GD-1",
      amount: "10.00",
      currency: "USD",
      code: "1",
    };
    for (const answer of [
      json({ type: "400", result: "Error" }),
      json({ type: "200", message: "" }),
      json({ type: "200", response: [{ ...entry, orderNumber: "GD-2" }] }),
      json({ type: "200", response: [{ ...entry, code: undefined }] }),
      json({ type: "200", response: [{ ...entry, code: "" }] }),
      json({ type: "200", response: [{ ...entry, amount: "1,000.00" }] }),
      json({ type: "200", response: [{ ...entry, currency: undefined }] }),
      new Response("<html>Mantenimiento</html>", { status: 503 }),
    ]) {
      answers.consult = () => answer;
      expect(await port.orderStatus("GD-1")).toEqual({ status: "unknown" });
    }
    answers.consult = () => Promise.reject(new Error("network"));
    expect(await port.orderStatus("GD-1")).toEqual({ status: "unknown" });
  });

  it("sends the owner only to a Tilopay page", async () => {
    const start = () =>
      port.startCardSave({
        saveId: "s",
        returnUrl: "https://app.example.test/r",
        email: "owner@example.test",
        name: "Ana María Prueba",
        locale: "es",
      });
    await start();
    expect(sent("processTokenize")[0]!.body).toMatchObject({
      firstname: "Ana",
      lastname: "María Prueba",
      redirect: "https://app.example.test/r",
      token_version: "v2",
    });
    for (const url of [
      "http://secure.tilopay.com/x",
      "https://tilopay.com.example.test/x",
      "https://eviltilopay.com/x",
      "javascript:alert(1)",
    ]) {
      answers.processTokenize = () => json({ type: "100", url });
      await expect(start()).rejects.toThrow(PaymentGatewayError);
    }
    answers.processTokenize = () => json({ type: "300", result: "Error" });
    await expect(start()).rejects.toThrow("HTTP 200, type 300");
  });

  it("fails when a card was not deleted", async () => {
    answers["user/card-remove"] = () => json({ type: "200", status: 0, message: "No" });
    await expect(port.deleteCard({ token: "t", email: "e" })).rejects.toThrow(PaymentGatewayError);
  });

  it("keeps the token and the credentials out of its errors", async () => {
    const secrets = /token-approved|api-user|api-password|shop-key|owner@example\.test/;
    answers["user/card-remove"] = ({ body }) => json({ type: "400", result: JSON.stringify(body) });
    const refused = await port
      .deleteCard({ token: "token-approved", email: "owner@example.test" })
      .catch((error: unknown) => error as Error);
    answers["user/card-remove"] = ({ body }) => Promise.reject(new Error(JSON.stringify(body)));
    const broken = await port
      .deleteCard({ token: "token-approved", email: "owner@example.test" })
      .catch((error: unknown) => error as Error);
    for (const error of [refused, broken] as Error[]) {
      expect(error).toBeInstanceOf(PaymentGatewayError);
      expect(`${error.message} ${error.stack} ${String(error.cause)}`).not.toMatch(secrets);
    }
  });
});
