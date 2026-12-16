import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type {
  CardCharge,
  CardSaveInput,
  CardSaveResult,
  OrderStatus,
  PaymentPort,
  SavedCard,
} from "./port.js";
import { PaymentGatewayError } from "./port.js";

/**
 * The simulated gateway (spec 034b research R3), for every stage but production: a hosted page with
 * test cards instead of card fields, signed returns, and a memory of its orders. It charges nothing.
 */
export interface SimulatedOrder {
  orderNumber: string;
  amountCents: number;
  currency: string;
  outcome: "paid" | "declined";
  /** Until then the gateway "does not answer" about the order. */
  answersAt: Date;
}

/** The gateway's own memory, shared by the API and the worker. */
export interface SimulatedGatewayStore {
  /** Keeps an order; a number that exists already is refused, as a real gateway does. */
  add(order: SimulatedOrder): Promise<boolean>;
  find(orderNumber: string): Promise<SimulatedOrder | null>;
}

export const SIMULATED_CARDS = {
  approved: { brand: "Visa", last4: "4242" },
  declined: { brand: "Mastercard", last4: "0002" },
  no_answer: { brand: "Visa", last4: "0119" },
} as const satisfies Record<string, { brand: string; last4: string }>;
export type SimulatedCard = keyof typeof SIMULATED_CARDS;

export function isSimulatedCard(value: unknown): value is SimulatedCard {
  return typeof value === "string" && Object.hasOwn(SIMULATED_CARDS, value);
}

const PAGE_MINUTES = 30;
const NO_ANSWER_MINUTES = 30;
const DECLINE_CODE = "51";
const EXPIRES_MONTH = "2030-12";

/** What the hosted page knows: which save it is for and where to return. */
export interface SimulatedPageSession {
  saveId: string;
  returnUrl: string;
  locale: "es" | "en";
  expiresAt: string;
}

export class SimulatedPaymentAdapter implements PaymentPort {
  readonly provider = "simulated" as const;

  /**
   * @param key signing key (derived from a deployment secret, never a literal)
   * @param pagesUrl the public origin that serves `/api/v1/simulated-provider/card`
   */
  constructor(
    private readonly key: Buffer,
    private readonly pagesUrl: string,
    private readonly store: SimulatedGatewayStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private sign(text: string): string {
    return createHmac("sha256", this.key).update(text).digest("base64url");
  }

  private matches(text: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(text));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  async startCardSave(input: CardSaveInput): Promise<{ url: string }> {
    const session: SimulatedPageSession = {
      saveId: input.saveId,
      returnUrl: input.returnUrl,
      locale: input.locale,
      expiresAt: new Date(this.now().getTime() + PAGE_MINUTES * 60_000).toISOString(),
    };
    const body = Buffer.from(JSON.stringify(session)).toString("base64url");
    const token = `${body}.${this.sign(`page:${body}`)}`;
    return { url: `${this.pagesUrl}/api/v1/simulated-provider/card?session=${token}` };
  }

  /** The hosted page's session, or null when it is forged or expired. */
  readPage(session: string): SimulatedPageSession | null {
    // Exactly two base64url parts: the page writes the session into its links.
    const [, body, signature] = /^([\w-]+)\.([\w-]+)$/.exec(session) ?? [];
    if (!body || !signature || !this.matches(`page:${body}`, signature)) return null;
    const page = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as SimulatedPageSession;
    return new Date(page.expiresAt) > this.now() ? page : null;
  }

  /** Where the page sends the browser after a test card is chosen, or after «Cancelar» (null). */
  finishPage(page: SimulatedPageSession, card: SimulatedCard | null): string {
    const answer: Record<string, string> =
      card === null
        ? { result: "cancelled" }
        : {
            result: "saved",
            token: `sim_${card}_${randomBytes(12).toString("hex")}`,
            brand: SIMULATED_CARDS[card].brand,
            last4: SIMULATED_CARDS[card].last4,
            expires: EXPIRES_MONTH,
          };
    const url = new URL(page.returnUrl);
    for (const [name, value] of Object.entries(answer)) url.searchParams.set(name, value);
    url.searchParams.set("signature", this.sign(answerText(page.saveId, answer)));
    return url.toString();
  }

  async confirmCardSave(saveId: string, query: Record<string, string>): Promise<CardSaveResult> {
    const { signature, ...answer } = query;
    if (!signature || !this.matches(answerText(saveId, answer), signature)) {
      return { status: "unconfirmed" };
    }
    if (answer.result !== "saved") return { status: "failed" };
    const card: SavedCard = {
      token: answer.token ?? "",
      brand: answer.brand ?? "",
      last4: answer.last4 ?? "",
      expiresMonth: answer.expires ?? null,
    };
    return cardOf(card.token) ? { status: "saved", card } : { status: "unconfirmed" };
  }

  async deleteCard(card: { token: string }): Promise<void> {
    if (!cardOf(card.token)) throw new PaymentGatewayError("deleteCard", "unknown card");
  }

  async chargeCard(charge: CardCharge): Promise<void> {
    const card = cardOf(charge.token);
    if (!card) return;
    const now = this.now();
    await this.store.add({
      orderNumber: charge.orderNumber,
      amountCents: charge.amountCents,
      currency: charge.currency,
      outcome: card === "declined" ? "declined" : "paid",
      answersAt: card === "no_answer" ? new Date(now.getTime() + NO_ANSWER_MINUTES * 60_000) : now,
    });
  }

  async orderStatus(orderNumber: string): Promise<OrderStatus> {
    const order = await this.store.find(orderNumber);
    if (!order) return { status: "not_found" };
    if (order.answersAt > this.now()) return { status: "unknown" };
    if (order.outcome === "declined") return { status: "declined", code: DECLINE_CODE };
    return {
      status: "paid",
      reference: `SIM-${orderNumber}`,
      amountCents: order.amountCents,
      currency: order.currency,
    };
  }
}

/** The signed text: the save it belongs to and every field, in a fixed order. */
function answerText(saveId: string, answer: Record<string, string>): string {
  const fields = Object.entries(answer).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify(["return", saveId, fields]);
}

function cardOf(token: string): SimulatedCard | null {
  const match = /^sim_([a-z_]+)_[0-9a-f]{24}$/.exec(token);
  return match && isSimulatedCard(match[1]) ? match[1] : null;
}
