import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { AuditPurchaseDetail } from "@guidesk/contracts";
import {
  CorrectDialog,
  correctionPreview,
  parseNewTotal,
} from "../components/admin/audit/staff-change-dialogs";

vi.mock("next/navigation", () => ({
  usePathname: () => "/es/admin/purchases/all",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

/** Spec 033b FR-001, FR-014: «Corregir monto» previews what changes and accepts only a new total. */
describe("«Corregir monto»", () => {
  it("previews the commission, each share rounded on its own, and the guest's points", () => {
    // ₡75 000 at 5 % + 3 %: ₡3 750 + ₡2 250; ₡7 500: ₡375 + ₡225.
    expect(correctionPreview(75_000, 7_500, { guideskBp: 500, hostBp: 300 })).toEqual({
      commissionFrom: 6_000,
      commissionTo: 600,
      pointsFrom: 75,
      pointsTo: 7,
    });
    // ₡1 010 at 2.5 % + 2.5 %: ₡25.25 rounds to ₡25 twice, not ₡50.50 to ₡51.
    expect(correctionPreview(2_000, 1_010, { guideskBp: 250, hostBp: 250 }).commissionTo).toBe(50);
  });

  it("takes whole colones from ₡1 to ₡5 000 000 that differ from the current total", () => {
    expect(parseNewTotal("7500", 75_000)).toBe(7_500);
    expect(parseNewTotal("₡7 500", 75_000)).toBe(7_500);
    expect(parseNewTotal("7.500", 75_000)).toBe(7_500);
    expect(parseNewTotal("5,000,000", 1)).toBe(5_000_000);
    expect(parseNewTotal("75000", 75_000)).toBeNull();
    expect(parseNewTotal("0", 75_000)).toBeNull();
    expect(parseNewTotal("5000001", 75_000)).toBeNull();
    expect(parseNewTotal("12,5", 75_000)).toBeNull();
    expect(parseNewTotal("7 50", 75_000)).toBeNull();
    expect(parseNewTotal("-10", 75_000)).toBeNull();
    expect(parseNewTotal("diez", 75_000)).toBeNull();
    expect(parseNewTotal("", 75_000)).toBeNull();
  });

  it("shows the current amount and a labelled field for the new one and the reason", () => {
    const detail = {
      business: { id: "b1", name: "Soda La Choza", status: "active", demo: false },
      totalCrc: 75_000,
      commissionRates: { guideskBp: 500, hostBp: 300 },
    } as unknown as AuditPurchaseDetail;
    const html = render(
      createElement(CorrectDialog, {
        locale: "es",
        detail,
        onSubmit: async () => {},
        onCancel: () => {},
      }),
    );
    expect(html).toContain("Corregir el monto de Soda La Choza");
    expect(html).toContain("Monto registrado: ₡75");
    expect(html).toContain("Monto nuevo (₡)");
    expect(html).toContain("Motivo");
    expect(html).toMatch(/<button type="submit"[^>]*disabled/);
  });
});
