import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import type { StaffUsers } from "@guidesk/contracts";
import es from "@guidesk/i18n/messages/es.json";
import { StaffList } from "../components/admin/staff-users-page";

const DAY_MS = 86_400_000;

/** Fictional administrators: the master, one added by the master, one pending, one expired. */
function users(canManage: boolean): StaffUsers {
  const old = new Date(Date.now() - 9 * DAY_MS).toISOString();
  return {
    canManage,
    masterName: "Ana Mora",
    administrators: [
      {
        userId: "u-master",
        name: "Ana Mora",
        email: "ana@example.com",
        master: true,
        addedBy: null,
        addedAt: null,
      },
      {
        userId: "u-luis",
        name: "Luis Vargas",
        email: "luis@example.com",
        master: false,
        addedBy: "Ana Mora",
        addedAt: "2026-11-20T15:00:00.000Z",
      },
    ],
    invitations: [
      {
        id: "i-diego",
        email: "diego@example.com",
        invitedBy: "Ana Mora",
        invitedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        expired: false,
      },
      {
        id: "i-old",
        email: "old@example.com",
        invitedBy: "Ana Mora",
        invitedAt: old,
        expiresAt: new Date(Date.parse(old) + 7 * DAY_MS).toISOString(),
        expired: true,
      },
    ],
  };
}

function render(canManage: boolean): string {
  const noop = () => undefined;
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(StaffList, {
        users: users(canManage),
        locale: "es",
        onRemoveAdmin: noop,
        onRemoveInvitation: noop,
        onInviteAgain: noop,
      }),
    }),
  );
}

/** «Usuarios» (spec 039, design D1, mockups 09 and 11). */
describe("«Usuarios»", () => {
  it("gives the master «Quitar acceso» on everyone but itself, which can't be removed", () => {
    const html = render(true);
    expect(html).toContain("No se puede quitar");
    expect(html).toContain('aria-label="Quitar acceso a Luis Vargas"');
    expect(html).not.toContain('aria-label="Quitar acceso a Ana Mora"');
    expect(html).toContain('aria-label="Quitar acceso a diego@example.com"');
    expect(html).toContain('aria-label="Invitar de nuevo a old@example.com"');
    expect(html).not.toContain('aria-label="Invitar de nuevo a diego@example.com"');
  });

  it("shows the others the same people with no buttons", () => {
    const html = render(false);
    expect(html).toContain("Luis Vargas");
    expect(html).toContain("diego@example.com");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("No se puede quitar");
  });

  it("says who added each one and marks the master, pending and expired invitations", () => {
    const html = render(true);
    expect(html).toContain("Principal desde el inicio");
    expect(html).toContain("Ana Mora · 20 nov");
    expect(html).toContain("Ana Mora · hoy");
    expect(html).toContain('<span class="badge badge-success">Principal</span>');
    expect(html).toContain('<span class="badge badge-waiting">Pendiente</span>');
    expect(html).toContain('<span class="badge badge-neutral">Venció</span>');
    expect(html).toContain("Entra con este correo y crea su passkey");
    // Not stored, so not shown (design D1).
    expect(html).not.toContain("Último ingreso");
  });
});
