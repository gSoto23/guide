import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { AccountDetail } from "@guidesk/contracts";
import { AccountTools } from "../components/admin/account-tools";
import { AccountsPage } from "../components/admin/accounts-page";
import { AdminMeContext } from "../components/admin/admin-gate";
import {
  accountStatusClass,
  parseLimit,
  parsePrice,
  parseReplies,
  planBody,
  planForm,
  planFormErrors,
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
    { id: "h1", name: "Casa Uno", plan: "free", status: "active" },
    { id: "h2", name: "Casa Dos", plan: "free", status: "active" },
    { id: "h3", name: "Casa Vieja", plan: "free", status: "removed" },
  ],
  custom: { aiReplies: null },
  prices: { proCents: 450, businessCents: null },
  extraPropertyPlan: null,
  limits: { aiReplies: 50 },
  totalCents: 0,
  topUps: [],
  planNote: null,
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
    expect(accountStatusClass("demo")).toBe("badge badge-neutral");
  });

  it("paints the search and the tools, without the demo form outside the staff gate", () => {
    const html = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "es",
        messages: es,
        timeZone: "America/Costa_Rica",
        children: createElement(AccountsPage, { locale: "es" }),
      }),
    );
    expect(html).toContain("Cuentas y planes");
    expect(html).toContain("Buscar cuenta o correo");
    expect(html).toContain("Límites y herramientas");
    expect(html).toContain("Ayuda con IA por propiedad");
    expect(html).not.toContain("Cuenta de demostración");
  });

  it("shows the demo form only where the API allows demo accounts (FR-035)", () => {
    const tools = (demoAllowed: boolean) =>
      renderToStaticMarkup(
        createElement(NextIntlClientProvider, {
          locale: "es",
          messages: es,
          timeZone: "America/Costa_Rica",
          children: createElement(AdminMeContext.Provider, {
            value: { name: "Equipo", email: "staff@example.com", demoAllowed },
            children: createElement(AccountTools),
          }),
        }),
      );
    expect(tools(true)).toContain("Cuenta de demostración");
    expect(tools(false)).not.toContain("Cuenta de demostración");
  });
});
