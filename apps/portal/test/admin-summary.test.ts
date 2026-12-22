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
});

const december: AdminSummary = {
  month: "2026-12",
  months: ["2026-12", "2026-11"],
  asOfDay: 15,
  tiles: {
    purchases: 18,
    salesCrc: 337_500,
    commissionCrc: 40_500,
    businessesActive: 5,
    businessesInNetwork: 6,
    businessesWarned: 1,
    businessesIncomplete: 1,
    hostAccounts: 5,
    hostProperties: 16,
  },
  pending: {
    overdue: {
      count: 2,
      businessCount: 2,
      totalCrc: 20_460,
      businesses: ["Bosque Nuboso Tours", "Soda La Ceiba"],
      month: "2026-10",
    },
    warnings: 2,
    latestWarning: { rule: "heavy_day", detail: { purchases: 3, day: "2026-12-14" } },
    invoices: { count: 4, flagged: 1, away: 1 },
    missing: 1,
    oldestMissing: { business: "Café y Cacao La Loma", approxAmountCrc: 12_000 },
    notRegistering: 0,
    cardFailed: {
      count: 1,
      first: { workspaceId: "w1", name: "Cabinas Sol", nextAttemptOn: "2026-12-23" },
    },
  },
  sales: {
    top: [
      { business: business("b1", "Artesanía El Guayabo"), salesCrc: 208_000 },
      { business: business("b2", "Marisquería Brisa"), salesCrc: 45_500 },
    ],
    others: { count: 3, salesCrc: 84_000 },
  },
  split: { hostCrc: 16_875, guideskCrc: 23_625 },
};

const quiet: AdminSummary["pending"] = {
  overdue: { count: 0, businessCount: 0, totalCrc: 0, businesses: [], month: null },
  warnings: 0,
  latestWarning: null,
  invoices: { count: 0, flagged: 0, away: 0 },
  missing: 0,
  oldestMissing: null,
  notRegistering: 0,
  cardFailed: { count: 0, first: null },
};

/** A1 (spec 033 T014; FR-002 to FR-006; spec 039 drawing 01): the figures as staff read them. */
describe("SummaryFigures", () => {
  it("shows the four numbers as drawn", () => {
    const html = render(december);
    expect(html).toContain("Ventas en la red");
    expect(html).toMatch(/₡337\s500/);
    expect(html).toContain("18 compras");
    expect(html).toMatch(/₡40\s500/);
    expect(html).toMatch(/12\s?%\sde las ventas/);
    // Five active, one of them incomplete: 4 of the 6 in the network are active and complete.
    expect(html).toContain("4 de 6");
    expect(html).toContain("1 con aviso, 1 incompleto");
    expect(html).toContain("Cuentas de anfitriones");
    expect(html).toContain("16 casas");
    expect(html).toContain("stat-tiles-joined");
  });

  it("lists what waits, each row a link to its list, with what the drawing says under it", () => {
    const html = render(december);
    // Spec 039 review: «Cobros» opens on the oldest overdue month, where the statement is listed.
    expect(html).toContain('href="/es/admin/collections?month=2026-10"');
    expect(html).toContain("2 cobros vencidos");
    expect(html).toMatch(/Bosque Nuboso Tours y Soda La Ceiba · ₡20\s460/);
    expect(html).toContain('href="/es/admin/purchases/invoices"');
    expect(html).toContain("4 compras por revisar");
    expect(html).toContain("1 lejos del comercio");
    expect(html).toContain('href="/es/admin/purchases/warnings"');
    expect(html).toContain("2 avisos de códigos");
    expect(html).toContain("3 compras en un día · 14 dic");
    expect(html).toContain('href="/es/admin/purchases/missing"');
    expect(html).toContain("1 huésped dice que falta una compra");
    expect(html).toMatch(/Café y Cacao La Loma · cerca de ₡12\s000/);
    expect(html).toContain("Ver reporte");
    expect(html).toContain('href="/es/admin/accounts?account=w1"');
    expect(html).toContain("1 cuenta con la tarjeta rechazada");
    expect(html).toContain("Cabinas Sol · próximo intento el 23 dic");
    // Spec 039: a purchase without a photo is no alert, so «Resumen» never counts them.
    expect(html).not.toContain("sin foto");
    // Nothing to do is left out.
    expect(html).not.toContain("#not-registering");
  });

  it("names two overdue businesses and counts the rest", () => {
    const html = render({
      ...december,
      pending: {
        ...december.pending,
        overdue: {
          count: 4,
          businessCount: 4,
          totalCrc: 9_000,
          businesses: ["Uno", "Dos"],
          month: "2026-11",
        },
      },
    });
    expect(html).toMatch(/Uno, Dos y 2 más · ₡9\s000/);
    // FR-109: «y N más» counts businesses, each named once; the title counts statements.
    const twice = render({
      ...december,
      pending: {
        ...december.pending,
        overdue: {
          count: 3,
          businessCount: 2,
          totalCrc: 9_000,
          businesses: ["Bosque Nuboso Tours", "Soda La Ceiba"],
          month: "2026-11",
        },
      },
    });
    expect(twice).toMatch(/Bosque Nuboso Tours y Soda La Ceiba · ₡9\s000/);
    expect(twice).not.toContain("más");
  });

  it("says when nothing waits", () => {
    const html = render({ ...december, pending: quiet });
    expect(html).toContain("Nada por atender.");
    expect(html).not.toContain("home-task");
  });

  it("lists the top businesses, then the others in one bar, and the commission's split", () => {
    const html = render(december);
    expect(html).toContain("Ventas por comercio");
    expect(html.indexOf("Artesanía El Guayabo")).toBeLessThan(html.indexOf("Marisquería Brisa"));
    expect(html).toContain("Otros 3 comercios");
    expect(html).not.toContain("Otro comercio");
    expect(html).toContain("Cómo se reparte la comisión");
    expect(html).toMatch(/Guidesk <strong>₡23\s625<\/strong>/);
    expect(html).toMatch(/Anfitriones <strong>₡16\s875<\/strong>/);
  });

  it("says a past month had no purchases, and the current one has none yet", () => {
    const empty = { ...december, sales: { top: [], others: null } };
    expect(render({ ...empty, asOfDay: null })).toContain("No hubo compras en este mes.");
    expect(render(empty)).toContain("Todavía no hay compras este mes.");
  });
});
