import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { ProviderAccess, ProviderBusiness } from "@guidesk/contracts";
import { BusinessSwitcher } from "../components/provider/business-switcher";
import {
  ProviderContext,
  type ProviderContextValue,
} from "../components/provider/provider-context";
import { ProviderShell } from "../components/provider/provider-shell";

/**
 * The business panel's account and businesses (spec 041 FR-017 to FR-019): «Cerrar sesión» in the
 * sidebar's foot and in the account menu, and the business chooser, with its chevron, only for a
 * person with more than one business. Fictional data.
 */
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/es/provider",
}));

const BUSINESS: ProviderBusiness = {
  businessId: "b0000000-0000-4000-8000-000000000001",
  name: "Soda La Choza",
  category: "food",
  zoneName: "La Fortuna",
  country: "CR",
  status: "active",
  role: "owner",
  offer: null,
  isShop: false,
  lock: null,
  timeZone: "America/Costa_Rica",
  takesBookings: false,
  bookingsToAnswer: 0,
  hasBookings: false,
};

function accessTo(businessId: string, businessName: string): ProviderAccess {
  return {
    accessId: `a${businessId.slice(1)}`,
    businessId,
    businessName,
    category: "food",
    zoneName: "La Fortuna",
    country: "CR",
    role: "owner",
    businessStatus: "active",
    welcomed: true,
  };
}

function render(node: ReactNode, businesses: number): string {
  const accesses = [
    accessTo(BUSINESS.businessId, BUSINESS.name),
    accessTo("b0000000-0000-4000-8000-000000000002", "Tienda El Recuerdo"),
  ].slice(0, businesses);
  const value: ProviderContextValue = {
    locale: "es",
    accesses,
    access: accesses[0]!,
    business: BUSINESS,
    person: { name: "Ana Prueba", email: "ana@example.com" },
    contactEmail: null,
    switchBusiness: () => undefined,
    refresh: async () => undefined,
  };
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(ProviderContext.Provider, { value }, node),
    }),
  );
}

describe("the business chooser (spec 041 FR-019)", () => {
  it("is plain text, with no chevron or menu, for one business", () => {
    const html = render(createElement(BusinessSwitcher), 1);
    expect(html).toContain("Soda La Choza");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("provider-business-menu");
    expect(html).not.toContain("Cambiar de comercio");
  });

  it("is a button with a chevron that lists the businesses, and only them, for several", () => {
    const html = render(createElement(BusinessSwitcher), 2);
    expect(html).toMatch(/class="provider-business-button"[^>]*>.*Cambiar de comercio.*<svg/);
    expect(html).toContain("Tienda El Recuerdo");
    expect(html).not.toContain("Cerrar sesión");
    expect(html).not.toContain("Salir");
  });
});

describe("«Cerrar sesión» in the panel (spec 041 FR-017, FR-018)", () => {
  it("sits in the sidebar's foot and in the account menu", () => {
    const html = render(createElement(ProviderShell, null, "Contenido"), 1);
    const foot = html.slice(html.indexOf('<div class="side-foot">'));
    expect(foot).toMatch(/^<div class="side-foot">.*Ana Prueba.*>Cerrar sesión<\/button>/);
    const menu = html.slice(html.indexOf('id="provider-account-menu"'));
    expect(menu).toMatch(/Ana Prueba.*>Cerrar sesión<\/button>/);
    expect(html).toContain('aria-label="Tu cuenta"');
  });
});
