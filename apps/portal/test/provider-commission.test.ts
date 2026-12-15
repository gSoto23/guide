import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import en from "@guidesk/i18n/messages/en.json";
import es from "@guidesk/i18n/messages/es.json";
import type { ProviderAccess, ProviderBusiness, ProviderStatement } from "@guidesk/contracts";
import { providerDestinations } from "../components/provider/destinations";
import {
  ProviderContext,
  type ProviderContextValue,
} from "../components/provider/provider-context";
import { StatementBody, StatementPage } from "../components/provider/statement-view";
import { ProviderWelcome } from "../components/provider/welcome";

/**
 * Commission visibility in the provider panel (founder decision, 2026-12-10, «Solo el total a
 * pagar del mes»): no rate or commission on the welcome, in Compras or on a purchase; Estado is the
 * Dueño's only, with the month's total to pay; a Caja sees no amount owed anywhere.
 */
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const BUSINESS: ProviderBusiness = {
  businessId: "b0000000-0000-4000-8000-000000000001",
  name: "Soda La Choza",
  category: "food",
  zoneName: "La Fortuna",
  country: "CR",
  status: "active",
  role: "owner",
  offer: { guestDiscountBp: 1000, conditionEs: "En consumo en el local", conditionEn: null },
  isShop: false,
  lock: null,
  timeZone: "America/Costa_Rica",
  takesBookings: false,
  bookingsToAnswer: 0,
};

function context(role: "owner" | "cashier"): ProviderContextValue {
  const access: ProviderAccess = {
    accessId: "a0000000-0000-4000-8000-000000000001",
    businessId: BUSINESS.businessId,
    businessName: BUSINESS.name,
    category: BUSINESS.category,
    zoneName: BUSINESS.zoneName,
    country: BUSINESS.country,
    role,
    businessStatus: "active",
    welcomed: true,
  };
  return {
    locale: "es",
    accesses: [access],
    access,
    business: { ...BUSINESS, role },
    contactEmail: null,
    switchBusiness: () => undefined,
    refresh: async () => undefined,
  };
}

function render(node: ReactNode, role: "owner" | "cashier" = "owner"): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(ProviderContext.Provider, { value: context(role) }, node),
    }),
  );
}

const BLOCK_ENDS = new Set(["/p", "/h1", "/h2", "/li", "/tr", "/th", "/td", "/dt", "/dd"]);

/**
 * The visible text, one line per block, for a readable snapshot. It reads the markup React wrote
 * character by character (no tag-stripping pattern), keeping only what is outside the tags.
 */
function text(html: string): string {
  const lines: string[] = [];
  let line = "";
  let tag: string | null = null;
  for (const char of html) {
    if (tag === null) {
      if (char === "<") tag = "";
      else line += char;
    } else if (char === ">") {
      if (BLOCK_ENDS.has(tag)) {
        lines.push(line);
        line = "";
      }
      tag = null;
    } else {
      tag += char;
    }
  }
  lines.push(line);
  return lines
    .map((item) => item.replace(/[\u00a0\u202f]/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

const STATEMENT: ProviderStatement = {
  month: "2026-12",
  current: true,
  purchases: [
    {
      purchaseId: "p0000000-0000-4000-8000-000000000001",
      deviceTime: "2026-12-09T18:00:00.000Z",
      code: "LF-7K3Q-M9P2",
      totalCrc: 18_750,
      hasInvoice: false,
    },
  ],
  adjustments: [],
  redemptions: [],
  reversals: [],
  totals: { count: 1, salesCrc: 18_750, totalCrc: 1_501 },
  issued: null,
  contactEmail: null,
};

const statement = (data: ProviderStatement, isShop = false) =>
  render(
    createElement(StatementBody, {
      data,
      locale: "es",
      businessId: BUSINESS.businessId,
      timeZone: BUSINESS.timeZone,
      isShop,
    }),
  );

describe("commission visibility (founder decision, 2026-12-10)", () => {
  it("gives Estado to the Dueño only", () => {
    const owner = { role: "owner", takesBookings: false } as const;
    expect(providerDestinations(owner).map((place) => place.id)).toEqual([
      "validate",
      "purchases",
      "statement",
    ]);
    const cashier = { role: "cashier", takesBookings: false } as const;
    expect(providerDestinations(cashier).map((place) => place.id)).toEqual([
      "validate",
      "purchases",
    ]);
    // A Caja who types the address gets nothing, then goes back to Validar.
    expect(render(createElement(StatementPage), "cashier")).toBe("");
  });

  it("shows the guest's discount on the welcome, and no commission, for either role", () => {
    const offerOf = (role: "owner" | "cashier") =>
      text(render(createElement(ProviderWelcome), role))
        .split("\n")
        .slice(3, 8)
        .join("\n");
    expect(offerOf("cashier")).toBe(offerOf("owner"));
    expect(offerOf("cashier")).toMatchInlineSnapshot(`
      "Tu oferta en la red
      10% de descuento al huésped
      En consumo en el local
      Según tu contrato con Guidesk
      En caja, así funciona"
    `);
  });

  it("shows the Dueño the month's total to pay, with no commission on any line", () => {
    expect(text(statement(STATEMENT))).toMatchInlineSnapshot(`
      "Estado de cuenta
      diciembre de 2026
      Total a pagar del mes, hasta hoy
      ₡1 501
      Se cobra al cerrar el mes.
      Compras
      1
      Ventas con Guidesk
      ₡18 750
      Compras registradas
      Compras registradasFecha
      Código
      Monto
      Factura
      9 dic
      LF-7K3Q-M9P2
      ₡18 750
      LF-7K3Q-M9P2
      9 dic · ₡18 750
      Escríbele a tu contacto de Guidesk con el código y la fecha.
      Cómo se cobra
      El mes se paga antes del día 10 del mes siguiente, por transferencia o SINPE Móvil. Guidesk te envía los datos de la cuenta con el estado del mes.
      Meses anteriores"
    `);
    // Staging, 2026-12-14: the day wrapped to «10 / dic»; its cell keeps one line.
    expect(statement(STATEMENT)).toContain('<th scope="row" class="statement-day">9 dic</th>');
    const shop = text(
      statement(
        {
          ...STATEMENT,
          purchases: [],
          redemptions: [
            {
              redemptionId: "r0000000-0000-4000-8000-000000000001",
              createdAt: "2026-12-09T18:00:00.000Z",
              points: 40,
            },
          ],
          totals: { count: 0, salesCrc: 0, totalCrc: -5_000 },
        },
        true,
      ),
    );
    expect(shop).toContain("Guidesk te paga\n₡5 000");
    expect(shop).not.toContain("Se cobra al cerrar el mes.");
  });

  it("shows a closed month's issued statement and the earlier purchases it bills (spec 031)", () => {
    const closed: ProviderStatement = {
      ...STATEMENT,
      month: "2026-11",
      current: false,
      adjustments: [
        {
          purchaseId: "p0000000-0000-4000-8000-000000000002",
          deviceTime: "2026-10-31T18:00:00.000Z",
          code: "LF-2W8R-X4N6",
          totalCrc: 20_000,
          hasInvoice: false,
          madeMonth: "2026-10",
          note: "late",
          cancelled: false,
        },
      ],
      issued: {
        status: "overdue",
        dueOn: "2026-12-10",
        paidOn: null,
        paidMethod: null,
        invoiceReference: "SIM-202611-000042",
      },
    };
    const body = text(statement(closed));
    expect(body).toContain("Total a pagar del mes\n₡1 501");
    expect(body).toContain("Vencido desde el 10 dic");
    expect(body).toContain("Factura simulada SIM-202611-000042.");
    expect(body).toContain("Compras de meses anteriores");
    expect(body).toContain("Llegó después del cierre de octubre de 2026");
    expect(body).not.toContain("Se cobra al cerrar el mes.");
    const paid = text(
      statement({
        ...closed,
        adjustments: [],
        issued: {
          ...closed.issued!,
          status: "paid",
          paidOn: "2026-12-08",
          paidMethod: "sinpe_movil",
        },
      }),
    );
    expect(paid).toContain("Pagado el 8 dic por SINPE Móvil");
    const refund = text(
      statement({
        ...closed,
        totals: { count: 0, salesCrc: 0, totalCrc: -5_000 },
        issued: { ...closed.issued!, status: "sent" },
      }),
    );
    expect(refund).toContain("Guidesk te paga\n₡5 000");
  });

  it("lists a credit Guidesk gives back as an adjustment, with no amount (spec 033b FR-018)", () => {
    const body = text(
      statement(
        {
          ...STATEMENT,
          purchases: [],
          reversals: [
            {
              redemptionId: "r0000000-0000-4000-8000-000000000002",
              createdAt: "2026-11-20T18:00:00.000Z",
              points: 80,
              madeMonth: "2026-11",
            },
          ],
          totals: { count: 0, salesCrc: 0, totalCrc: 5_000 },
        },
        true,
      ),
    );
    expect(body).toContain("Compras de meses anteriores");
    expect(body).toContain("Canje revertido por Guidesk80 puntosCanjeado en noviembre de 2026");
  });

  it("has no provider message that names a commission, in Spanish or English", () => {
    for (const messages of [es.provider, en.provider]) {
      expect(JSON.stringify(messages)).not.toMatch(/comisi|commission/i);
    }
  });
});
