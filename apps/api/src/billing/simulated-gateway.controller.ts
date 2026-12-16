import { createHash } from "node:crypto";
import { Controller, Get, Inject, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import {
  isSimulatedCard,
  SIMULATED_CARDS,
  SimulatedPaymentAdapter,
  type PaymentPort,
  type SimulatedCard,
} from "@guidesk/integrations";
import { Public } from "../auth/public.decorator.js";
import { ApiProblem } from "../common/problem.js";
import { PAYMENTS } from "../integrations/integrations.module.js";

const COPY = {
  es: {
    title: "Pasarela de prueba",
    body: "Aquí no se cobra nada y no se escribe ninguna tarjeta. Elige una tarjeta de prueba.",
    cards: { approved: "aprueba el cobro", declined: "lo rechaza", no_answer: "no contesta" },
    cancel: "Cancelar",
  },
  en: {
    title: "Test gateway",
    body: "Nothing is charged here and no card is typed. Choose a test card.",
    cards: { approved: "approves the charge", declined: "declines it", no_answer: "no answer" },
    cancel: "Cancel",
  },
} as const;

const STYLE = `
body{margin:0;font:17px/1.5 system-ui,sans-serif;color:#1c1c1e;background:#f2f2f7}
main{max-width:26rem;margin:0 auto;padding:2.5rem 1.25rem}
h1{font-size:1.5rem;margin:0 0 .5rem}
a{display:block;margin-top:.75rem;padding:.875rem 1rem;border-radius:.75rem;background:#fff;
color:#1c1c1e;border:1px solid #8e8e93;text-decoration:none}
a:focus-visible{outline:3px solid #1c1c1e;outline-offset:2px}
`;
/** Only this page's own style runs: no script, no image, no other address. */
const PAGE_CSP = `default-src 'none'; style-src 'sha256-${createHash("sha256").update(STYLE).digest("base64")}'; frame-ancestors 'none'; base-uri 'none'`;

/**
 * The simulated gateway's hosted page (spec 034b research R3). It exists only with the simulated
 * adapter, which the production stage refuses; with any other gateway it answers 404. It has no
 * card fields: each choice is a link back to Guidesk with a signed answer.
 */
@Public()
@Controller("v1/simulated-provider")
export class SimulatedGatewayController {
  constructor(@Inject(PAYMENTS) private readonly payments: PaymentPort) {}

  @Get("card")
  card(
    @Query() query: { session?: string | string[]; card?: string | string[] },
    @Res() reply: FastifyReply,
  ): void {
    const gateway = this.payments;
    const session = typeof query.session === "string" ? query.session : "";
    const page = gateway instanceof SimulatedPaymentAdapter ? gateway.readPage(session) : null;
    if (!(gateway instanceof SimulatedPaymentAdapter) || !page) {
      throw new ApiProblem(404, "not_found");
    }
    if (query.card !== undefined) {
      const card = isSimulatedCard(query.card) ? query.card : null;
      void reply.redirect(gateway.finishPage(page, card), 303);
      return;
    }
    void reply
      .header("content-type", "text/html; charset=utf-8")
      .header("content-security-policy", PAGE_CSP)
      .send(pageHtml(page.locale, session));
  }
}

function pageHtml(locale: "es" | "en", session: string): string {
  const copy = COPY[locale];
  // The session is base64url and a dot, as `readPage` just verified: nothing to escape.
  const link = (card: SimulatedCard | "cancel", text: string) =>
    `<a href="/api/v1/simulated-provider/card?session=${session}&amp;card=${card}">${text}</a>`;
  const cards = (Object.keys(SIMULATED_CARDS) as SimulatedCard[]).map((card) => {
    const { brand, last4 } = SIMULATED_CARDS[card];
    return link(card, `${brand} •••• ${last4}: ${copy.cards[card]}`);
  });
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${copy.title}</title><style>${STYLE}</style></head><body><main><h1>${copy.title}</h1><p>${copy.body}</p>${cards.join("")}${link("cancel", copy.cancel)}</main></body></html>`;
}
