import { z } from "zod";
import type {
  CardCharge,
  CardSaveInput,
  CardSaveResult,
  OrderStatus,
  PaymentPort,
} from "./port.js";
import { PaymentGatewayError } from "./port.js";

/**
 * Tilopay (ADR-0007, spec 034b), written from its public documentation as read on 2026-12-15 and
 * never called yet: it waits for the founder's account (specs/034b-card-billing/tilopay-checklist.md).
 * What the documentation leaves open stays closed here: an answer that cannot be read is `unknown`,
 * and a saved card is never confirmed until `OrderHash` can be checked.
 */
const API = "https://app.tilopay.com/api/v1";
const TIMEOUT_MS = 20_000;
const RENEW_SESSION_EARLY_MS = 5 * 60_000;

export interface TilopaySettings {
  apiUser: string;
  apiPassword: string;
  key: string;
}

const text = z.union([z.string(), z.number()]).transform(String);
const sessionAnswer = z.object({ access_token: z.string().min(1), expires_in: z.coerce.number() });
const hostedPageAnswer = z.object({ type: text, url: z.url() });
const removeAnswer = z.object({ type: text, status: text });
const orderAnswer = z.object({
  type: text,
  response: z.array(
    z.object({
      id_tilopay: text.optional(),
      orderNumber: text,
      amount: text.optional(),
      currency: z.string().optional(),
      code: text.optional(),
    }),
  ),
});

interface Answer {
  status: number;
  body: unknown;
}

export class TilopayAdapter implements PaymentPort {
  readonly provider = "tilopay" as const;
  private session: { token: string; until: number } | null = null;

  constructor(
    private readonly settings: TilopaySettings,
    private readonly send: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  async startCardSave(input: CardSaveInput): Promise<{ url: string }> {
    const [first = input.name, ...rest] = input.name.trim().split(/\s+/);
    const answer = await this.call("processTokenize", {
      redirect: input.returnUrl,
      key: this.settings.key,
      email: input.email,
      language: input.locale,
      firstname: first,
      lastname: rest.join(" ") || first,
      token_version: "v2",
    });
    const page = hostedPageAnswer.safeParse(answer.body);
    if (!page.success || page.data.type !== "100" || !isTilopayPage(page.data.url)) {
      throw new PaymentGatewayError("startCardSave", describe(answer));
    }
    return { url: page.data.url };
  }

  async confirmCardSave(_saveId: string, query: Record<string, string>): Promise<CardSaveResult> {
    return { status: query.code === "1" ? "unconfirmed" : "failed" };
  }

  async deleteCard(card: { token: string; email: string }): Promise<void> {
    const answer = await this.call("user/card-remove", {
      key: this.settings.key,
      email: card.email,
      token: card.token,
    });
    const removed = removeAnswer.safeParse(answer.body);
    if (!removed.success || removed.data.type !== "200" || removed.data.status !== "1") {
      throw new PaymentGatewayError("deleteCard", describe(answer));
    }
  }

  async chargeCard(charge: CardCharge): Promise<void> {
    await this.openSession();
    try {
      await this.call("processRecurrentPayment", {
        key: this.settings.key,
        amount: decimalAmount(charge.amountCents),
        currency: charge.currency,
        orderNumber: charge.orderNumber,
        capture: "1",
        email: charge.email,
        card: charge.token,
        hashVersion: "V2",
      });
    } catch (error) {
      // The request may have arrived: only the order's status says what happened.
      if (!(error instanceof PaymentGatewayError)) throw error;
    }
  }

  async orderStatus(orderNumber: string): Promise<OrderStatus> {
    let answer: Answer;
    try {
      answer = await this.call("consult", { key: this.settings.key, orderNumber });
    } catch (error) {
      if (error instanceof PaymentGatewayError) return { status: "unknown" };
      throw error;
    }
    const parsed = orderAnswer.safeParse(answer.body);
    if (!parsed.success || parsed.data.type !== "200") return { status: "unknown" };
    if (parsed.data.response.length === 0) return { status: "not_found" };
    const own = parsed.data.response.filter((entry) => entry.orderNumber === orderNumber);
    const paid = own.find((entry) => entry.code === "1");
    if (paid) {
      const amountCents = centsOf(paid.amount);
      if (amountCents === null || !paid.currency || !paid.id_tilopay) return { status: "unknown" };
      return { status: "paid", reference: paid.id_tilopay, amountCents, currency: paid.currency };
    }
    const declined = own.find((entry) => entry.code);
    return declined ? { status: "declined", code: declined.code ?? null } : { status: "unknown" };
  }

  /** The session's token, kept until five minutes before it expires. */
  private async openSession(): Promise<string> {
    if (this.session && this.session.until > this.now()) return this.session.token;
    const answer = await this.post("login", {
      apiuser: this.settings.apiUser,
      password: this.settings.apiPassword,
    });
    const opened = sessionAnswer.safeParse(answer.body);
    if (answer.status !== 200 || !opened.success) {
      throw new PaymentGatewayError("login", `HTTP ${answer.status}`);
    }
    this.session = {
      token: opened.data.access_token,
      until: this.now() + opened.data.expires_in * 1000 - RENEW_SESSION_EARLY_MS,
    };
    return this.session.token;
  }

  /** A call with the session; a refused session is opened again once. */
  private async call(path: string, body: Record<string, string>): Promise<Answer> {
    const answer = await this.post(path, body, await this.openSession());
    if (answer.status !== 401) return answer;
    this.session = null;
    const again = await this.post(path, body, await this.openSession());
    if (again.status === 401) throw new PaymentGatewayError(path, "HTTP 401");
    return again;
  }

  private async post(path: string, body: Record<string, string>, token?: string): Promise<Answer> {
    let response: Response;
    let content: string;
    try {
      response = await this.send(`${API}/${path}`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...(token ? { authorization: `bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      content = await response.text();
    } catch {
      // The cause can quote the request, so it is not kept.
      throw new PaymentGatewayError(path, "no answer");
    }
    try {
      return { status: response.status, body: JSON.parse(content) as unknown };
    } catch {
      return { status: response.status, body: null };
    }
  }
}

/** The HTTP status and the answer's `type`: the body decides, not the status. */
function describe(answer: Answer): string {
  const type = z.object({ type: text }).safeParse(answer.body);
  return `HTTP ${answer.status}, type ${type.success ? type.data.type.slice(0, 10) : "none"}`;
}

/** The owner is sent only to a Tilopay page. */
function isTilopayPage(address: string): boolean {
  const url = new URL(address);
  return (
    url.protocol === "https:" &&
    (url.hostname === "tilopay.com" || url.hostname.endsWith(".tilopay.com"))
  );
}

function decimalAmount(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function centsOf(amount: string | undefined): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(amount ?? "");
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}
