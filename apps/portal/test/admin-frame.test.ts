import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { AdminFrame } from "../components/admin/admin-frame";
import { ADMIN_DESTINATIONS, currentAdminDestination } from "../components/admin/destinations";

vi.mock("next/navigation", () => ({ usePathname: () => "/es/admin/souvenirs" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

function render(): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(AdminFrame, {
        locale: "es",
        me: { name: "Ana Staff", email: "ana@example.com", demoAllowed: true },
        children: createElement("main", null, "contenido"),
      }),
    }),
  );
}

/** The admin frame (spec 027 T016, FR-006, FR-007). */
describe("admin frame", () => {
  it("lists Comercios, Souvenirs, Cobros, Pagos and Cuentas in that order, in the sidebar and the bottom bar", () => {
    expect(ADMIN_DESTINATIONS.map((item) => item.id)).toEqual([
      "businesses",
      "souvenirs",
      "collections",
      "payouts",
      "accounts",
    ]);
    const html = render();
    const labels = [
      ...html.matchAll(/<span>(Comercios|Souvenirs|Cobros|Pagos|Cuentas)<\/span>/g),
    ].map((m) => m[1]);
    const order = ["Comercios", "Souvenirs", "Cobros", "Pagos", "Cuentas"];
    expect(labels).toEqual([...order, ...order]);
  });

  it("shows the «Admin» pill, the team line and the link back, with no workspace switcher", () => {
    const html = render();
    expect(html).toContain('<span class="admin-pill">Admin</span>');
    expect(html).toContain("Equipo Guidesk · Admin Guidesk");
    expect(html).toContain("Ana Staff");
    expect(html).toContain('href="/es/start"');
    expect(html).toContain("Portal de anfitrión");
    expect(html).not.toContain("switcher");
  });

  it("marks the current destination", () => {
    const html = render();
    expect(html).toMatch(
      /href="\/es\/admin\/souvenirs"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/es\/admin\/souvenirs"/,
    );
    expect(html.match(/aria-current="page"/g)).toHaveLength(2);
  });

  it.each([
    ["/es/admin/businesses", "businesses"],
    ["/en/admin/businesses/abc", "businesses"],
    ["/es/admin/souvenirs", "souvenirs"],
    ["/es/admin/accounts/abc", "accounts"],
    ["/es/admin/collections", "collections"],
    ["/es/admin/payouts", "payouts"],
    ["/es/admin", null],
    ["/es/admin/businessesx", null],
    ["/es/properties", null],
  ])("%s belongs to %s", (path, expected) => {
    expect(currentAdminDestination(path)).toBe(expected);
  });
});
