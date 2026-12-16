import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { AdminSummary } from "@guidesk/contracts";
import { SummaryFigures } from "../components/admin/summary-view";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) =>
    createElement("a", { href }, children),
}));

function render(data: AdminSummary): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(SummaryFigures, { locale: "es", data }),
    }),
  );
}

const business = (id: string, name: string) => ({
  id,
  name,
  status: "active" as const,
  demo: false,
});

const december: AdminSummary = {
  month: "2026-12",
  months: ["2026-12", "2026-11"],
  asOfDay: 15,
  tiles: {
    purchases: 42,
    salesCrc: 1_250_000,
    commissionCrc: 62_500,
    businessesActive: 12,
    businessesInNetwork: 14,
  },
  pending: {
    overdue: { count: 2, totalCrc: 9_500 },
    warnings: 3,
    invoices: { count: 6, flagged: 1 },
    missing: 0,
    notRegistering: 1,
  },
  sales: {
    top: [
      { business: business("b1", "Soda La Choza"), salesCrc: 500_000 },
      { business: business("b2", "Café Volcán"), salesCrc: 300_000 },
    ],
    others: { count: 3, salesCrc: 450_000 },
  },
  split: { hostCrc: 37_500, guideskCrc: 25_000 },
};

/** A1 (spec 033 T014; FR-002 to FR-006): the figures as staff read them. */
describe("SummaryFigures", () => {
  it("shows the four tiles", () => {
    const html = render(december);
    expect(html).toContain("Compras del mes");
    expect(html).toContain(">42<");
    expect(html).toMatch(/₡1\s250\s000/);
    expect(html).toMatch(/₡62\s500/);
    expect(html).toContain("12 de 14");
  });

  it("links each pending line to its list, and says «Nada pendiente» for an empty one", () => {
    const html = render(december);
    expect(html).toContain('href="/es/admin/collections"');
    expect(html).toMatch(/2 comercios · ₡9\s500/);
    expect(html).toContain('href="/es/admin/purchases/warnings"');
    expect(html).toContain("3 avisos abiertos");
    expect(html).toContain('href="/es/admin/purchases/invoices"');
    expect(html).toContain("6 facturas, 1 marcada");
    expect(html).toContain('href="/es/admin/purchases/missing"');
    expect(html).toContain("Nada pendiente");
    expect(html).toContain('href="/es/admin/purchases/warnings#not-registering"');
    expect(html).toContain("1 comercio este mes");
  });

  it("lists the top businesses, then the others in one bar, and the split", () => {
    const html = render(december);
    expect(html).toContain("Ventas por comercio · diciembre de 2026");
    expect(html.indexOf("Soda La Choza")).toBeLessThan(html.indexOf("Café Volcán"));
    expect(html).toContain("Otros 3 comercios");
    expect(html).toMatch(
      /Para anfitriones ₡37\s500 · Guidesk ₡25\s000 antes del costo de los canjes/,
    );
  });

  it("says a past month had no purchases, and the current one has none yet", () => {
    const empty = { ...december, sales: { top: [], others: null } };
    expect(render({ ...empty, asOfDay: null })).toContain("No hubo compras en este mes.");
    expect(render(empty)).toContain("Todavía no hay compras este mes.");
  });
});
