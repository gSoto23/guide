import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import type { BusinessAccess, BusinessDetail } from "@guidesk/contracts";
import es from "@guidesk/i18n/messages/es.json";
import { AccessList } from "../components/admin/access-list";
import { ConfirmProvider } from "../components/confirm-dialog";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

const PENDING: BusinessAccess = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "caja@example.com",
  role: "cashier",
  status: "pending",
  activatedAt: null,
  lastSeenAt: null,
  blocked: false,
};

function render(accesses: BusinessAccess[]): string {
  const detail = { id: "00000000-0000-4000-8000-0000000000b1", accesses } as BusinessDetail;
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(
        ConfirmProvider,
        null,
        createElement(AccessList, { detail, onChanged: () => undefined }),
      ),
    }),
  );
}

/** The menu's items, in order. */
const items = (html: string) =>
  [...html.matchAll(/role="menuitem"[^>]*>([^<]+)</g)].map((match) => match[1]);

/** «Quién entra al panel» (spec 045 FR-D06, FR-D08, the founder's design of 2026-12-28). */
describe("the access list", () => {
  it("offers «Reenviar correo» first while an access is pending", () => {
    expect(items(render([PENDING]))).toEqual(["Reenviar correo", "Cambiar a Dueño", "Quitar"]);
  });

  it("doesn't offer it once the access is active, or while the business is out of the network", () => {
    const active = { ...PENDING, status: "active" as const, activatedAt: "2026-12-20T15:00:00Z" };
    expect(items(render([active]))).toEqual(["Cambiar a Dueño", "Quitar"]);
    expect(items(render([{ ...PENDING, blocked: true }]))).toEqual(["Cambiar a Dueño", "Quitar"]);
  });

  it("says the people get an email to sign in", () => {
    expect(render([PENDING])).toContain(
      "Les enviamos un correo para entrar, con Google o con un código. Sin contraseña.",
    );
  });
});
