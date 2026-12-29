import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { AccountDetail } from "@guidesk/contracts";
import { AccountBilling } from "../components/admin/account-billing";
import { AccountsPage } from "../components/admin/accounts-page";
import {
  accountStatusClass,
  chargeOpen,
  parseLimit,
  parsePrice,
  parseReplies,
  planBody,
  planForm,
  planFormChanged,
  planFormErrors,
  planMixLine,
  startMonths,
} from "../lib/admin/accounts";

const ACCOUNT: AccountDetail = {
  workspaceId: "w1",
  name: "Casa Lapa",
  ownerEmail: "host@example.com",
  properties: 2,
  mix: { free: 2, pro: 0, business: 0 },
  replies: { used: 50, limit: 50 },
  status: "at_cap",
  houses: [
    {
      id: "h1",
      name: "Casa Uno",
      plan: "free",
      status: "active",
      photoUrl: null,
      zone: null,
      guide: null,
    },
    {
      id: "h2",
      name: "Casa Dos",
      plan: "free",
      status: "active",
      photoUrl: null,
      zone: null,
      guide: null,
    },
    {
      id: "h3",
      name: "Casa Vieja",
      plan: "free",
      status: "removed",
      photoUrl: null,
      zone: null,
      guide: null,
    },
  ],
  team: [{ email: "host@example.com", role: "owner", pending: false }],
  custom: { aiReplies: null },
  prices: { proCents: 450, businessCents: null },
  extraPropertyPlan: null,
  limits: { aiReplies: 50 },
  totalCents: 0,
  topUps: [],
  planNote: null,
  billing: {
    card: { brand: "Visa", last4: "4242" },
    charges: [
      {
        id: "c2",
        month: "2027-02",
        totalCents: 823,
        state: "failed",
        reason: "card",
        attempts: 3,
        nextAttemptOn: null,
        reference: null,
      },
      {
        id: "c1",
        month: "2027-01",
        totalCents: 500,
        state: "paid",
        reason: null,
        attempts: 1,
        nextAttemptOn: null,
        reference: "SIM-1",
      },
    ],
  },
  changedAt: "2026-12-01T12:00:00.000Z",
};

/** The account forms' rules and the page's first paint (spec 027 US6). */
describe("account forms", () => {
  it("reads custom limits: blank is the plan's value, else 1 to 1 000 000", () => {
    expect(parseLimit("")).toBeNull();
    expect(parseLimit(" 1 000 000 ")).toBe(1_000_000);
    expect(parseLimit("0")).toBe("invalid");
    expect(parseLimit("1000001")).toBe("invalid");
    expect(parseLimit("2.5")).toBe("invalid");
  });

  it("reads top-up amounts from 1 to 100 000", () => {
    expect(parseReplies("100 000")).toBe(100_000);
    expect(parseReplies("100001")).toBeNull();
    expect(parseReplies("0")).toBeNull();
    expect(parseReplies("1,5")).toBeNull();
  });

  it("reads volume prices in USD: blank is the list price, else 0 to 1 000 with 2 decimals", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("0")).toBe(0);
    expect(parsePrice("4,5")).toBe(450);
    expect(parsePrice(" 4.50 ")).toBe(450);
    expect(parsePrice("1000")).toBe(100_000);
    expect(parsePrice("1000.01")).toBe("invalid");
    expect(parsePrice("4.555")).toBe("invalid");
    expect(parsePrice("-1")).toBe("invalid");
  });

  it("needs a note, keeps 2 Free houses at most, and sends only the houses that changed", () => {
    const form = planForm(ACCOUNT);
    expect(form).toMatchObject({
      houses: { h1: "free", h2: "free", h3: "free" },
      aiReplies: "",
      proPrice: "4.50",
      businessPrice: "",
      extra: "none",
    });
    expect(planFormErrors(form, ACCOUNT)).toEqual({ note: "note" });
    const ready = {
      ...form,
      houses: { ...form.houses, h2: "pro" as const },
      aiReplies: "2000",
      extra: "business" as const,
      note: " Socio piloto ",
    };
    expect(planFormErrors(ready, ACCOUNT)).toEqual({});
    expect(planBody(ready, ACCOUNT)).toEqual({
      properties: [{ propertyId: "h2", plan: "pro" }],
      aiReplies: 2000,
      proPriceCents: 450,
      businessPriceCents: null,
      extraPropertyPlan: "business",
      note: "Socio piloto",
      expectedChangedAt: "2026-12-01T12:00:00.000Z",
    });
    // An archived house never counts toward the 2 Free; a third active one would.
    const third = {
      ...ACCOUNT,
      houses: [...ACCOUNT.houses.slice(0, 2), { ...ACCOUNT.houses[2]!, status: "active" as const }],
    };
    expect(
      planFormErrors({ ...ready, houses: { h1: "free", h2: "free", h3: "free" } }, third),
    ).toEqual({
      houses: "free",
    });
    expect(
      planFormErrors({ ...ready, aiReplies: "0", proPrice: "x", businessPrice: "1001" }, ACCOUNT),
    ).toEqual({ aiReplies: "limit", proPrice: "price", businessPrice: "price" });
  });

  it("gives each status its pill", () => {
    expect(accountStatusClass("at_cap")).toContain("badge-waiting");
    expect(accountStatusClass("ok")).toContain("badge-success");
  });

  it("names the plan mix, the dearest first (spec 039 drawing 08)", () => {
    const name = (plan: string) => plan.charAt(0).toUpperCase() + plan.slice(1);
    expect(planMixLine({ free: 0, pro: 4, business: 2 }, name)).toBe("2 Business, 4 Pro");
    expect(planMixLine({ free: 1, pro: 0, business: 0 }, name)).toBe("1 Free");
    expect(planMixLine({ free: 0, pro: 0, business: 0 }, name)).toBe("");
  });

  it("knows when the plans form holds a change, whatever the note says", () => {
    const form = planForm(ACCOUNT);
    expect(planFormChanged({ ...form, note: "Socio piloto" }, ACCOUNT)).toBe(false);
    expect(planFormChanged({ ...form, houses: { ...form.houses, h1: "pro" } }, ACCOUNT)).toBe(true);
    expect(planFormChanged({ ...form, aiReplies: "2000" }, ACCOUNT)).toBe(true);
    expect(planFormChanged({ ...form, extra: "pro" }, ACCOUNT)).toBe(true);
  });

  it("paints the search and «Cobros y límites», with no demo form (spec 039 FR-001)", () => {
    const html = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "es",
        messages: es,
        timeZone: "America/Costa_Rica",
        children: createElement(AccountsPage, { locale: "es" }),
      }),
    );
    expect(html).toContain("<h1");
    expect(html).toContain(">Cuentas</h1>");
    expect(html).toContain("Buscar cuenta o correo");
    expect(html).toContain("Cobros y límites");
    expect(html).not.toContain("Cuenta de demostración");
  });
});

/** Spec 034b US5: the card, the months and when charging starts. */
describe("card and charges", () => {
  it("shows the card's last digits and each month, with actions only on an unpaid one", () => {
    const html = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "es",
        messages: es,
        children: createElement(AccountBilling, {
          account: ACCOUNT,
          locale: "es",
          onSaved: () => undefined,
        }),
      }),
    );
    expect(html).toContain("Visa •••• 4242");
    // An unpaid month shows the months at once (spec 039 drawing 08).
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Ocultar cobros");
    expect(html).toContain("febrero 2027 · USD\u00a08,23");
    expect(html).toContain("Falló, sin más intentos");
    expect(html).toContain("La tarjeta no pasó · 3 intentos");
    expect(html).toContain("Recibo SIM-1");
    expect(html.match(/Reintentar/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Condonar febrero 2027"');
    expect(html).not.toContain('aria-label="Condonar enero 2027"');
    expect(["sent", "paid", "waived"].some((state) => chargeOpen(state as "sent"))).toBe(false);
  });

  it("offers a year of months from the earliest one, keeping the current choice", () => {
    const months = startMonths("2027-11", null);
    expect(months).toHaveLength(12);
    expect(months.slice(0, 3)).toEqual(["2027-11", "2027-12", "2028-01"]);
    expect(startMonths("2027-11", "2027-12")).toHaveLength(12);
    expect(startMonths("2027-11", "2027-10")[0]).toBe("2027-10");
  });

  it("marks a failed card and no card as problems", () => {
    expect(accountStatusClass("card_failed")).toContain("badge-danger");
    expect(accountStatusClass("no_card")).toContain("badge-danger");
  });
});
