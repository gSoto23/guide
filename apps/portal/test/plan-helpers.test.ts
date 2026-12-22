import { describe, expect, it } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { PlanBilling, PlanSummary } from "@guidesk/contracts";
import { ConfirmProvider } from "../components/confirm-dialog";
import { BuyPacksDialog } from "../components/plan/buy-packs-dialog";
import { HousePlanSelect } from "../components/plan/house-plan-select";
import { NewHousePlan } from "../components/plan/new-house-plan";
import { PaymentCard } from "../components/settings/payment-card";
import { PlanView } from "../components/settings/plan-card";
import type { WorkspaceApi } from "../lib/properties-api";
import {
  aiState,
  askMoreHref,
  chargingLine,
  formatRenewal,
  mixParts,
  newHousePlans,
  packsLastUntil,
  planRefusal,
  share,
  takeCardResult,
  unpaidCharge,
} from "../lib/plan";

/** Plan helpers (feature 011; top-ups from feature 019 US4). */
describe("AI reply state", () => {
  it("is ok below 80%, a warning from 80%, and paused or on a top-up when used up", () => {
    expect(aiState({ used: 399, limit: 500 }, 0)).toBe("ok");
    expect(aiState({ used: 400, limit: 500 }, 0)).toBe("warning");
    expect(aiState({ used: 499, limit: 500 }, 0)).toBe("warning");
    expect(aiState({ used: 500, limit: 500 }, 0)).toBe("paused");
    expect(aiState({ used: 512, limit: 500 }, 238)).toBe("topUp");
    expect(aiState({ used: 499, limit: 500 }, 238)).toBe("warning");
  });

  it("caps meters at 100%", () => {
    expect(share(238, 250)).toBe(95);
    expect(share(600, 500)).toBe(100);
  });

  it("builds a mail link with an encoded subject", () => {
    expect(askMoreHref("planes@example.com", "Más respuestas de IA: 1")).toBe(
      "mailto:planes@example.com?subject=M%C3%A1s%20respuestas%20de%20IA%3A%201",
    );
  });

  it("dates the renewal in Costa Rica time, with no time of day (spec 035 FR-038)", () => {
    expect(formatRenewal("es", "2027-01-01T06:00:00.000Z")).toBe("1 de enero");
    expect(formatRenewal("en", "2027-01-01T06:00:00.000Z")).toBe("January 1");
    // Midnight UTC on the 1st is still the 31st in Costa Rica.
    expect(formatRenewal("es", "2027-01-01T00:00:00.000Z")).toBe("31 de diciembre");
  });

  it("lists the plan mix Pro first, leaving out plans with no house (spec 034a FR-010)", () => {
    expect(mixParts({ free: 1, pro: 2, business: 1 })).toEqual([
      { plan: "pro", count: 2 },
      { plan: "business", count: 1 },
      { plan: "free", count: 1 },
    ]);
    expect(mixParts({ free: 0, pro: 0, business: 0 })).toEqual([]);
  });
});

const CARD = { brand: "Visa", last4: "4242", expiresMonth: "2029-12" };
const BILLING: PlanBilling = {
  firstMonth: null,
  card: null,
  canManage: true,
  canRemoveCard: false,
  estimate: { month: "2026-12", totalCents: 0 },
  open: [],
};
const summaryOf = (billing: Partial<PlanBilling>, used = 1) =>
  ({
    prices: { proCents: 500, businessCents: 1000, volume: false },
    free: { used, limit: 2 },
    billing: { ...BILLING, ...billing },
  }) as unknown as PlanSummary;
const api = {} as WorkspaceApi;
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      children: createElement(ConfirmProvider, { children: node }),
    }),
  );

/** Spec 034b: the card, the owner's plans and what is unpaid. */
describe("card billing", () => {
  it("says when Guidesk charges: not in the pilot, from a date, then each month", () => {
    expect(chargingLine("es", null, "2026-12-15")).toEqual({ key: "pilotNote" });
    expect(chargingLine("es", "2027-03", "2027-02-28")).toEqual({
      key: "chargesFrom",
      date: "1 de marzo",
    });
    expect(chargingLine("es", "2027-03", "2027-03-01")).toEqual({ key: "chargesMonthly" });
  });

  it("finds the month that failed, not one still waiting for its answer", () => {
    const charge = { month: "2027-01", totalCents: 823, nextAttemptOn: null } as const;
    const waiting = { ...charge, state: "sent", reason: null } as const;
    const failed = { ...charge, month: "2027-02", state: "declined", reason: "card" } as const;
    expect(unpaidCharge([waiting])).toBeNull();
    expect(unpaidCharge([waiting, failed])?.month).toBe("2027-02");
  });

  it("asks for a card before a paid plan, and keeps 2 Free houses", () => {
    expect(planRefusal("pro", summaryOf({}))).toBe("card_required");
    expect(planRefusal("pro", summaryOf({ card: CARD }))).toBeNull();
    expect(planRefusal("free", summaryOf({}, 2))).toBe("plan_limit_reached");
    expect(planRefusal("free", summaryOf({}, 1))).toBeNull();
    expect(newHousePlans(summaryOf({}, 1))).toEqual(["free", "pro", "business"]);
    expect(newHousePlans(summaryOf({}, 2))).toEqual(["pro", "business"]);
  });

  it("reads the gateway's result once and cleans the address", () => {
    const seen: string[] = [];
    const history = {
      state: null,
      replaceState: (_state: unknown, _title: string, url?: string | URL | null) =>
        void seen.push(String(url)),
    };
    const at = (search: string) => ({ pathname: "/es/settings/plan", search, hash: "" });
    expect(takeCardResult(at("?card=saved"), history)).toBe("saved");
    expect(takeCardResult(at("?a=1&card=failed"), history)).toBe("failed");
    expect(takeCardResult(at("?card=%3Cb%3E"), history)).toBeNull();
    expect(takeCardResult(at(""), history)).toBeNull();
    expect(seen).toEqual(["/es/settings/plan", "/es/settings/plan?a=1", "/es/settings/plan"]);
  });

  it("gives the owner the card's actions, and an admin its last digits only", () => {
    const card = (billing: Partial<PlanBilling>) =>
      render(
        createElement(PaymentCard, {
          api,
          locale: "es",
          billing: { ...BILLING, ...billing },
          onMessage: () => undefined,
          onChanged: () => undefined,
        }),
      );
    expect(card({})).toContain("Agregar tarjeta");
    const owner = card({ card: CARD });
    expect(owner).toContain("Visa •••• 4242");
    expect(owner).toContain("Vence 12/2029");
    expect(owner).toContain("Cambiar");
    expect(owner).not.toContain(">Quitar<");
    expect(card({ card: CARD, canRemoveCard: true })).toContain(">Quitar<");
    const admin = card({ card: CARD, canManage: false });
    expect(admin).toContain("4242");
    expect(admin).not.toContain("<button");
  });

  it("names each house's list, and lets a new house start on no plan by accident", () => {
    const house = {
      id: "h1",
      name: "Casa Colibrí",
      plan: "pro",
      priceCents: 500,
      cover: null,
    } as const;
    const list = render(
      createElement(HousePlanSelect, {
        api,
        locale: "es",
        house,
        summary: summaryOf({ card: CARD }),
        hintId: "asks",
        onSaved: () => undefined,
      }),
    );
    expect(list).toContain("Plan de Casa Colibrí");
    expect(list).toContain('aria-describedby="asks"');
    expect(list).toContain('<option value="pro" selected="">Pro</option>');
    const create = (billing: Partial<PlanBilling>, used: number) =>
      render(
        createElement(NewHousePlan, {
          locale: "es",
          summary: summaryOf(billing, used),
          value: "",
          onChange: () => undefined,
        }),
      );
    const full = create({ card: CARD }, 2);
    expect(full).toContain("Elige un plan");
    expect(full).toContain("Business · USD\u00a010 al mes");
    expect(full).not.toContain('value="free"');
    expect(create({}, 0)).toContain("Agrega una tarjeta para usar Pro o Business.");
    expect(create({ canManage: false }, 0)).toBe("");
  });
});

/** Spec 039: «Plan» as the founder's drawings 23 to 25, with the reply packs. */
describe("the Plan page", () => {
  const card = { brand: "Visa", last4: "4242", expiresMonth: "2030-12" };
  const house = (id: string, name: string, plan: "free" | "pro" | "business", cents: number) => ({
    id,
    name,
    plan,
    priceCents: cents,
    cover: null,
  });
  const full = (over: Partial<PlanSummary> = {}, billing: Partial<PlanBilling> = {}): PlanSummary =>
    ({
      workspaceId: "11111111-1111-4111-8111-111111111111",
      changedAt: null,
      properties: [
        {
          ...house("h1", "Casa Colibrí", "pro", 500),
          cover: {
            url: "https://media.example/large.webp",
            smallUrl: "https://media.example/s.webp",
          },
        },
        house("h2", "Casa Nido", "pro", 500),
        house("h3", "Casa Mango", "pro", 500),
        house("h4", "Villa Mar", "business", 1000),
      ],
      mix: { free: 0, pro: 3, business: 1 },
      prices: { proCents: 500, businessCents: 1000, volume: false },
      totalCents: 2500,
      free: { used: 0, limit: 2 },
      extraPropertyPlan: null,
      aiReplies: {
        limit: 500,
        used: 462,
        source: "plan",
        monthStart: "2026-12-01T06:00:00.000Z",
        resetsAt: "2027-01-01T06:00:00.000Z",
      },
      topUps: { balance: 0, items: [] },
      planReplies: { freeBase: 50, pro: 100, business: 200 },
      packs: { replies: 100, priceCents: 1000, maxPerPurchase: 10, available: true },
      billing: { ...BILLING, card, ...billing },
      contactEmail: "planes@example.com",
      ...over,
    }) as PlanSummary;
  const view = (summary: PlanSummary) =>
    render(
      createElement(PlanView, {
        api,
        locale: "es",
        summary,
        onMessage: () => undefined,
        onSummary: () => undefined,
        onReload: () => undefined,
      }),
    );
  const primaries = (html: string) => html.match(/button-primary/g)?.length ?? 0;

  it("shows the month's replies with the pack on sale, the total with the card, and each house", () => {
    const html = view(full());
    expect(html).toContain("Respuestas de IA, diciembre");
    expect(html).toContain('<span class="badge badge-waiting">Quedan 38</span>');
    expect(html).toContain('462 <span class="plan-of">de 500</span>');
    expect(html).toContain("plan-bar-warning");
    expect(html).toContain("Se renuevan el 1 de enero. Las comparten todas tus casas.");
    expect(html).toContain("100 respuestas más por USD\u00a010");
    expect(html).toContain("Se usan cuando se acaban las del mes. Duran 12 meses.");
    expect(html).toMatch(/class="button button-primary"[^>]*>Comprar<\/button>/);
    expect(primaries(html)).toBe(1);
    expect(html).toContain("USD\u00a025");
    expect(html).toContain("4 casas. Durante el piloto no se cobra.");
    expect(html).toContain("Visa •••• 4242");
    expect(html).toContain("Vence 12/2030");
    expect(html).toContain(">Cambiar<");
    expect(html).toContain("Plan de cada propiedad");
    expect(html).toContain('src="https://media.example/s.webp"');
    expect(html.match(/property-thumb-empty/g)).toHaveLength(3);
    expect(html).toContain("100 respuestas · USD\u00a05");
    expect(html).toContain("200 respuestas · USD\u00a010");
    expect(html).toContain("USD\u00a05 al mes");
    expect(html).toContain("Plan de Villa Mar");
    expect(html).toContain("Te pedimos confirmar antes de cambiar un plan.");
    expect(html).toContain("Precio al mes, por casa");
    expect(html).toContain("50 respuestas en total");
    expect(html).toContain("Hasta 2 casas por cuenta");
    expect(html).toContain("200 respuestas por casa");
    expect(html).toContain("Casas sin límite");
    // Founder 2026-12-21: «Recargas» and «Cómo se calcula» are gone.
    expect(html).not.toContain("Recargas");
    expect(html).not.toContain("Cómo se calcula");
  });

  it("shows replies bought or given until when they last, and «Comprar más» as a link", () => {
    const item = (expiresAt: string) => ({
      id: expiresAt,
      granted: 100,
      remaining: 100,
      addedAt: "2026-12-21T12:00:00.000Z",
      expiresAt,
    });
    const one = view(full({ topUps: { balance: 100, items: [item("2027-12-21T12:00:00.000Z")] } }));
    expect(one).toContain("+ 100 extra");
    expect(one).not.toContain("Quedan");
    expect(one).toContain("Duran hasta el 21 dic 2027");
    expect(one).toMatch(/class="button button-link"[^>]*>Comprar más<\/button>/);
    expect(primaries(one)).toBe(0);
    const two = view(
      full({
        topUps: {
          balance: 150,
          items: [item("2027-03-01T12:00:00.000Z"), item("2027-12-21T12:00:00.000Z")],
        },
      }),
    );
    expect(two).toContain("+ 150 extra");
    expect(two).toContain("Las primeras vencen el 1 mar 2027");
  });

  it("keeps the buy button off where packs aren't on sale, with the way to ask", () => {
    const off = { packs: { replies: 100, priceCents: 1000, maxPerPurchase: 10, available: false } };
    const html = view(full(off));
    expect(html).not.toContain(">Comprar<");
    expect(html).not.toContain("por USD");
    expect(html).toContain("Más respuestas de IA");
    expect(html).toContain('href="mailto:planes@example.com?subject=');
    expect(html).toContain("Pedir más respuestas");
    expect(view(full({ ...off, contactEmail: null }))).toContain(
      "Responde a cualquier correo de Guidesk para pedirlo.",
    );
  });

  it("lets an admin read the plans, the card and the packs, and change nothing", () => {
    const html = view(full({}, { canManage: false }));
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<select");
    expect(html).toContain('<span class="badge badge-neutral">Business</span>');
    expect(html).toContain("Solo la persona dueña de la cuenta cambia la tarjeta y los planes.");
    expect(html).toContain("100 respuestas más por USD\u00a010");
  });

  it("says when the month's replies are used up, and a limit agreed with Guidesk", () => {
    const html = view(
      full({ aiReplies: { ...full().aiReplies, used: 520, limit: 500, source: "custom" } }),
    );
    expect(html).toContain('<span class="badge badge-danger">Quedan 0</span>');
    expect(html).toContain('500 <span class="plan-of">de 500</span>');
    expect(html).toContain("Límite acordado con Guidesk. Se renuevan el 1 de enero.");
    // Used up with replies in reserve: those answer now, and the chip says the month's are gone.
    const reserve = view(
      full({
        aiReplies: { ...full().aiReplies, used: 500 },
        topUps: {
          balance: 40,
          items: [
            {
              id: "t1",
              granted: 100,
              remaining: 40,
              addedAt: "2026-12-01T12:00:00.000Z",
              expiresAt: "2027-12-01T12:00:00.000Z",
            },
          ],
        },
      }),
    );
    expect(reserve).toContain('<span class="badge badge-waiting">Quedan 0</span>');
    expect(reserve).toContain("plan-bar-topUp");
    expect(reserve).toContain("+ 40 extra");
  });

  it("asks how many packs, and shows what they give and cost before paying", () => {
    const html = render(
      createElement(BuyPacksDialog, {
        locale: "es",
        offer: { replies: 100, priceCents: 1000, maxPerPurchase: 10, available: true },
        card,
        onPay: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain("Comprar respuestas");
    expect(html).toContain('aria-label="Cerrar"');
    expect(html).toContain("Paquetes de 100");
    expect(html).toContain("USD\u00a010 cada uno");
    expect(html).toMatch(/aria-label="Un paquete menos" disabled=""/);
    expect(html).toContain('aria-label="Un paquete más"');
    expect(html).toContain("1 paquete");
    expect(html).toContain("<dt>Recibes</dt><dd>100 respuestas</dd>");
    expect(html).toContain("<dt>Tarjeta</dt><dd>Visa •••• 4242</dd>");
    expect(html).toContain("<dt>Pagas hoy</dt><dd>USD\u00a010</dd>");
    expect(html).toContain("Compra de prueba: no se cobra nada.");
    expect(html).toContain(">Pagar USD\u00a010<");
  });

  it("dates the packs 12 months ahead", () => {
    expect(packsLastUntil(new Date("2026-12-21T15:00:00Z")).toISOString()).toBe(
      "2027-12-21T15:00:00.000Z",
    );
  });
});
