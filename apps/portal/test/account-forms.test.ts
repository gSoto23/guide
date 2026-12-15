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
  plan: "free",
  replies: { used: 50, limit: 50 },
  status: "at_cap",
  custom: { properties: null, seats: 10, aiReplies: null },
  limits: { properties: 1, seats: 10, aiReplies: 50 },
  topUps: [],
  planNote: null,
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

  it("needs a note and sends the plan the staff member saw", () => {
    const form = planForm(ACCOUNT);
    expect(form.custom).toEqual({ properties: "", seats: "10", aiReplies: "" });
    expect(planFormErrors(form)).toEqual({ note: "note" });
    const ready = {
      ...form,
      plan: "pro" as const,
      note: " Socio piloto ",
      custom: { ...form.custom, aiReplies: "2000" },
    };
    expect(planFormErrors(ready)).toEqual({});
    expect(planBody(ready, ACCOUNT)).toEqual({
      plan: "pro",
      custom: { properties: null, seats: 10, aiReplies: 2000 },
      note: "Socio piloto",
      expected: { plan: "free", custom: ACCOUNT.custom },
    });
    expect(planFormErrors({ ...ready, custom: { ...ready.custom, seats: "0" } })).toEqual({
      seats: "limit",
    });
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
