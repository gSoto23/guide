import { describe, expect, it } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { PlanBilling, PlanSummary } from "@guidesk/contracts";
import { ConfirmProvider } from "../components/confirm-dialog";
import { HousePlanSelect } from "../components/plan/house-plan-select";
import { NewHousePlan } from "../components/plan/new-house-plan";
import { PaymentCard } from "../components/settings/payment-card";
import type { WorkspaceApi } from "../lib/properties-api";
import {
  aiState,
  askMoreHref,
  chargingLine,
  formatRenewal,
  mixParts,
  newHousePlans,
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
    expect(askMoreHref("planes@example.com", "Más respuestas de IA para el workspace 1")).toBe(
      "mailto:planes@example.com?subject=M%C3%A1s%20respuestas%20de%20IA%20para%20el%20workspace%201",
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
          onChanged: () => undefined,
        }),
      );
    expect(card({})).toContain("Agregar tarjeta");
    const owner = card({ card: CARD });
    expect(owner).toContain("Tarjeta •••• 4242 · Visa");
    expect(owner).toContain("vence 12/2029");
    expect(owner).toContain("Cambiar");
    expect(owner).not.toContain(">Quitar<");
    expect(card({ card: CARD, canRemoveCard: true })).toContain(">Quitar<");
    const admin = card({ card: CARD, canManage: false });
    expect(admin).toContain("4242");
    expect(admin).not.toContain("<button");
    expect(admin).toContain("Solo la persona dueña");
  });

  it("names each house's list, and lets a new house start on no plan by accident", () => {
    const house = { id: "h1", name: "Casa Colibrí", plan: "pro", priceCents: 500 } as const;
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
