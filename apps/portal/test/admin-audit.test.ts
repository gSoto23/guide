import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { AuditPurchaseRow, AuditWarningRow, MissingReportRow } from "@guidesk/contracts";
import { AuditWarningCard } from "../components/admin/audit/audit-warning-card";
import { PurchaseFlags, PurchaseRow } from "../components/admin/audit/invoices-tab";
import { MissingPurchaseItem } from "../components/admin/audit/missing-tab";
import { purchasesExportPath } from "../components/admin/audit/purchases-audit";
import { auditHref, formatMoment, isAuditTab, isFlagged } from "../lib/admin/audit";

vi.mock("next/navigation", () => ({
  usePathname: () => "/es/admin/purchases/warnings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

function render(element: ReactNode): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );
}

const business = (name: string, id = "b1") => ({
  id,
  name,
  status: "active" as const,
});

const heavyDay: AuditWarningRow = {
  id: "w1",
  rule: "heavy_day",
  code: { codeId: "c1", masked: "LF-••••-7KQ2" },
  businesses: [business("Soda La Choza"), business("Café Volcán", "b2")],
  detail: { day: "2026-04-07", purchases: 6 },
  createdAt: "2026-04-07T18:40:00Z",
  paused: false,
  review: null,
};

const row: AuditPurchaseRow = {
  id: "p1",
  business: business("Soda La Choza"),
  code: { codeId: "c1", masked: "LF-••••-7KQ2" },
  totalCrc: 17_500,
  commissionCrc: 1_400,
  deviceTime: "2026-12-12T18:40:00Z",
  receivedAt: "2026-12-12T18:40:05Z",
  late: false,
  location: { kind: "at_business" },
  oddTime: false,
  hasPhoto: true,
  codeWarned: false,
  state: "registered",
  review: "pending",
};

/** A4 (spec 033 T020, T026, T029, T032): tabs, flags, cards and times as staff read them. */
describe("audit helpers", () => {
  it("knows the four tabs and leaves empty filters out of an address", () => {
    expect(isAuditTab("invoices")).toBe(true);
    expect(isAuditTab("summary")).toBe(false);
    expect(auditHref("es", "all", { codeId: "c1", month: undefined, businessId: "" })).toBe(
      "/es/admin/purchases/all?codeId=c1",
    );
    expect(auditHref("en", "warnings")).toBe("/en/admin/purchases/warnings");
  });

  it("flags a purchase away, late, at an odd time or with a warned code (FR-017)", () => {
    expect(isFlagged(row)).toBe(false);
    expect(isFlagged({ ...row, location: { kind: "away", meters: 240 } })).toBe(true);
    expect(isFlagged({ ...row, late: true })).toBe(true);
    expect(isFlagged({ ...row, oddTime: true })).toBe(true);
    expect(isFlagged({ ...row, codeWarned: true })).toBe(true);
    // Spec 039 FR-032: a purchase without a receipt photo is not an alert.
    expect(isFlagged({ ...row, hasPhoto: false })).toBe(false);
    expect(isFlagged({ ...row, location: { kind: "no_business_pin" } })).toBe(false);
  });

  it("exports the purchase list on screen with its filters, and nothing else (spec 039)", () => {
    expect(purchasesExportPath("invoices", {}, "2026-12")).toBe(
      "/api/v1/admin/purchases/export?tab=invoices",
    );
    expect(purchasesExportPath("invoices", { businessId: "b1", photo: "none" }, "2026-12")).toBe(
      "/api/v1/admin/purchases/export?tab=invoices&businessId=b1&photo=none",
    );
    expect(purchasesExportPath("all", { businessId: "b1" }, "2026-11")).toBe(
      "/api/v1/admin/purchases/export?tab=all&month=2026-11&businessId=b1",
    );
    expect(purchasesExportPath("all", { codeId: "c1" }, "2026-11")).toBe(
      "/api/v1/admin/purchases/export?tab=all&codeId=c1",
    );
    expect(purchasesExportPath("all", { kind: "redemptions" }, "2026-11")).toBeNull();
    expect(purchasesExportPath("warnings", {}, "2026-11")).toBeNull();
    expect(purchasesExportPath("missing", {}, "2026-11")).toBeNull();
  });

  it("shows times in Costa Rica", () => {
    // 05:30 UTC on 1 December is 23:30 on 30 November in Costa Rica.
    // ICU versions write the Spanish day period as «p. m.», «p m.» or «p.m.».
    expect(formatMoment("es", "2026-12-01T05:30:00Z")).toMatch(/^30 nov, 11:30\sp\.?\s?m\.$/);
    expect(formatMoment("en", "2026-12-01T05:30:00Z")).toMatch(/^Nov 30, 11:30\sPM$/);
  });
});

describe("AuditWarningCard (FR-014 to FR-016)", () => {
  const card = (warning: AuditWarningRow) =>
    render(
      createElement(AuditWarningCard, {
        locale: "es",
        warning,
        onReview: () => undefined,
        onLift: () => undefined,
      }),
    );

  it("names the rule, the masked code and the businesses, with «Ver compras ›»", () => {
    const html = card(heavyDay);
    expect(html).toContain("6 compras en un día · 7 abr");
    expect(html).toContain("Código LF-••••-7KQ2");
    expect(html).toContain("Soda La Choza");
    expect(html).toContain("Café Volcán");
    expect(html).toContain('href="/es/admin/purchases/all?codeId=c1"');
    expect(html).toContain("Marcar revisado");
    expect(html).not.toContain("Levantar pausa");
  });

  it("offers «Levantar pausa» only while the business is paused", () => {
    const html = card({
      ...heavyDay,
      rule: "business_paused",
      code: null,
      businesses: [business("Soda La Choza")],
      detail: {},
      paused: true,
    });
    expect(html).toContain("Comercio en pausa");
    expect(html).toContain("En pausa");
    expect(html).toContain("Levantar pausa");
    expect(html).toContain("Sin código");
  });

  it("shows a reviewed warning's note, reviewer and time instead of the button", () => {
    const html = card({
      ...heavyDay,
      review: { by: "Ana Revisora", at: "2026-04-08T15:00:00Z", note: "Familia de 6" },
    });
    expect(html).toContain("Revisado: Familia de 6");
    expect(html).toContain("Ana Revisora");
    expect(html).not.toContain(">Marcar revisado");
  });
});

describe("PurchaseFlags (FR-018, FR-019)", () => {
  it("puts every flag in words", () => {
    const html = render(
      createElement(PurchaseFlags, {
        row: {
          ...row,
          location: { kind: "away", meters: 240 },
          late: true,
          review: "clarification",
        },
      }),
    );
    expect(html).toContain("Lejos del comercio, 240 m");
    expect(html).toContain("Llegó tarde");
    expect(html).toContain("Aclaración pedida");
  });

  it("gives a distance of 1 km or more in km (staging, 2026-12-15)", () => {
    const html = render(
      createElement(PurchaseFlags, { row: { ...row, location: { kind: "away", meters: 67_640 } } }),
    );
    expect(html).toContain("Lejos del comercio, 67,6 km");
  });

  it("says «Sin foto» as a plain fact, not a warning (spec 039 FR-032)", () => {
    const html = render(createElement(PurchaseFlags, { row: { ...row, hasPhoto: false } }));
    expect(html).toContain('<span class="badge">Sin foto</span>');
    expect(html).not.toContain("badge-waiting");
  });

  it("draws a row as one link: business and amount, then the day and the flags (drawing 05)", () => {
    const html = render(
      createElement(
        PurchaseRow,
        {
          href: "/es/admin/purchases/invoices?id=p1",
          current: true,
          flagged: true,
          name: "Bosque Nuboso Tours",
          amount: "₡33 500",
          when: "19 dic, 16:20",
        },
        createElement(PurchaseFlags, { row: { ...row, location: { kind: "away", meters: 2400 } } }),
      ),
    );
    expect(html).toMatch(/^<a [^>]*class="purchase-row is-flagged"/);
    expect(html).toContain('aria-current="page"');
    expect(
      html
        .replaceAll(/<[^<>]*>/g, " ")
        .replaceAll(/\s+/g, " ")
        .trim(),
    ).toBe("Bosque Nuboso Tours ₡33 500 19 dic, 16:20 Lejos del comercio, 2,4 km");
  });

  it("says «Por revisar» only where every review state mixes («Todas las compras»)", () => {
    expect(render(createElement(PurchaseFlags, { row }))).not.toContain("Por revisar");
    expect(render(createElement(PurchaseFlags, { row, withPending: true }))).toContain(
      "Por revisar",
    );
  });
});

describe("MissingPurchaseItem (FR-025, FR-026)", () => {
  const report: MissingReportRow = {
    id: "r1",
    business: business("Soda La Choza"),
    purchaseDate: "2026-12-12",
    approxAmountCrc: 9_000,
    note: "Pagué con tarjeta",
    code: { codeId: "c1", masked: "LF-••••-7KQ2" },
    createdAt: "2026-12-13T15:00:00Z",
    review: null,
  };
  const item = (row: MissingReportRow) =>
    render(
      createElement(MissingPurchaseItem, { locale: "es", report: row, onReview: () => undefined }),
    );

  it("shows the day, the amount, the guest's note, the masked code and the code's purchases", () => {
    const html = item(report);
    expect(html).toMatch(/12 dic · cerca de ₡9\s000/);
    expect(html).toContain("Nota del huésped: Pagué con tarjeta");
    expect(html).toContain("Código LF-••••-7KQ2");
    expect(html).toContain('href="/es/admin/purchases/all?codeId=c1"');
    expect(html).toContain("Marcar revisado");
  });

  it("shows staff's note once reviewed, without the button", () => {
    const html = item({
      ...report,
      note: null,
      review: { by: null, at: "2026-12-14T15:00:00Z", note: "Registrada después" },
    });
    expect(html).toContain("Sin nota del huésped.");
    expect(html).toContain("Revisado: Registrada después");
    expect(html).toContain("otra persona del equipo");
    expect(html).not.toContain(">Marcar revisado");
  });
});
