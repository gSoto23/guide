import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { AdminFrame } from "../components/admin/admin-frame";
import { ADMIN_DESTINATIONS, currentAdminDestination } from "../components/admin/destinations";

vi.mock("next/navigation", () => ({
  usePathname: () => "/es/admin/souvenirs",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

function render(hasWorkspace = true): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(AdminFrame, {
        locale: "es",
        me: { name: "Ana Staff", email: "ana@example.com", hasWorkspace },
        children: createElement("main", null, "contenido"),
      }),
    }),
  );
}

/** The admin frame (spec 027 T016, FR-006, FR-007; spec 033 T033, FR-029; spec 039 «Usuarios»). */
describe("admin frame", () => {
  it("lists the eight destinations in the plan's order in the sidebar, three in the bar and five under «Más»", () => {
    expect(ADMIN_DESTINATIONS.map((item) => item.id)).toEqual([
      "summary",
      "businesses",
      "souvenirs",
      "purchases",
      "collections",
      "payouts",
      "accounts",
      "users",
    ]);
    const html = render();
    const labels = [
      ...html.matchAll(
        /<span>(Resumen|Comercios|Souvenirs|Compras|Cobros|Pagos|Cuentas|Usuarios|Más)<\/span>/g,
      ),
    ].map((m) => m[1]);
    expect(labels).toEqual([
      ...["Resumen", "Comercios", "Souvenirs", "Compras", "Cobros", "Pagos", "Cuentas", "Usuarios"],
      ...["Resumen", "Comercios", "Compras", "Más"],
      ...["Souvenirs", "Cobros", "Pagos", "Cuentas", "Usuarios"],
    ]);
    expect(html).toMatch(/popovertarget="admin-more-menu"/i);
    expect(html).toContain('id="admin-more-menu"');
  });

  it("groups the sidebar under «Red», «Dinero» and «Personas» after Resumen (spec 039)", () => {
    const html = render();
    const sidebar = html.slice(0, html.indexOf("bottom-bar"));
    const order = [
      ...sidebar.matchAll(/<p class="side-group-title"[^>]*>([^<]+)<\/p>|<span>([^<]+)<\/span>/g),
    ]
      .map((m) => m[1] ?? m[2])
      .filter((text) => text !== "Admin");
    expect(order.slice(0, 12)).toEqual([
      "Resumen",
      "Red",
      ...["Comercios", "Souvenirs", "Compras"],
      "Dinero",
      ...["Cobros", "Pagos"],
      "Personas",
      ...["Cuentas", "Usuarios"],
      "Portal de anfitrión",
    ]);
    expect(html).toContain('<ul aria-labelledby="admin-group-money">');
  });

  it("puts the link back under «Más» on a phone, before «Cerrar sesión»", () => {
    const html = render();
    const more = html.slice(html.indexOf('id="admin-more-menu"'));
    expect(more).toMatch(/href="\/es\/start"[^>]*>.*Portal de anfitrión.*Cerrar sesión/);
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

  it("leaves out the link back for an account with no workspace, where it led back here (spec 045 FR-C02)", () => {
    const html = render(false);
    expect(html).not.toContain("Portal de anfitrión");
    expect(html).not.toContain('href="/es/start"');
    // The foot and «Más» keep the rest.
    expect(html).toContain("Ana Staff");
    expect(html.match(/more-item-button">Cerrar sesión<\/button>/g)).toHaveLength(2);
    const more = html.slice(html.indexOf('id="admin-more-menu"'));
    expect(more).toContain("Usuarios");
  });

  it("lets staff sign out from the sidebar and from «Más» (spec 035 FR-019)", () => {
    const html = render();
    expect(html.match(/more-item-button">Cerrar sesión<\/button>/g)).toHaveLength(2);
  });

  it("says «Más» opens a menu and whether it is open (spec 035 FR-019)", () => {
    const html = render();
    expect(html).toMatch(
      /popovertarget="admin-more-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="admin-more-menu"/i,
    );
  });

  it("marks the current destination", () => {
    const html = render();
    expect(html).toMatch(
      /href="\/es\/admin\/souvenirs"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/es\/admin\/souvenirs"/,
    );
    expect(html.match(/aria-current="page"/g)).toHaveLength(2);
    // Souvenirs lives under «Más» on phones, so «Más» is marked too.
    expect(html).toMatch(/class="bottom-item is-current"[^>]*popovertarget="admin-more-menu"/i);
  });

  it.each([
    ["/es/admin", "summary"],
    ["/en/admin/", "summary"],
    ["/es/admin/purchases/warnings", "purchases"],
    ["/es/admin/businesses", "businesses"],
    ["/en/admin/businesses/abc", "businesses"],
    ["/es/admin/souvenirs", "souvenirs"],
    ["/es/admin/accounts/abc", "accounts"],
    ["/es/admin/collections", "collections"],
    ["/es/admin/payouts", "payouts"],
    ["/es/admin/users", "users"],
    ["/es/admin/businessesx", null],
    ["/es/properties", null],
  ])("%s belongs to %s", (path, expected) => {
    expect(currentAdminDestination(path)).toBe(expected);
  });
});
