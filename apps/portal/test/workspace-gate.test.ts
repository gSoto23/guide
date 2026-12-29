import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { MeResponse } from "@guidesk/contracts";

const state: {
  pathname: string;
  context: { me: MeResponse | null; failed: boolean; refresh: () => Promise<void> } | null;
} = { pathname: "/es/home", context: null };

vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("@/lib/me-context", () => ({ useMeContext: () => state.context }));

const { ShellFrame, WorkspaceGate } = await import("../components/shell/workspace-gate");
const { SupportBanner } = await import("../components/shell/support-mode");

const MEMBERSHIP = {
  workspaceId: "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91",
  workspaceName: "Casa Prueba",
  role: "owner" as const,
  status: "active" as const,
};

function me(change: Partial<MeResponse>): MeResponse {
  return {
    user: { id: "u1", email: "ana@example.com", name: "Ana", preferredLanguage: "es" },
    memberships: [],
    lastWorkspaceId: null,
    mfa: { enabled: false },
    requiresMfaIn: [],
    isStaff: false,
    hasProviderAccess: false,
    support: null,
    ...change,
  };
}

function render(node: ReactNode): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, { locale: "es", messages: es, children: node }),
  );
}

function gate(): string {
  return render(
    createElement(WorkspaceGate, { locale: "es", children: createElement("main", null, "PAGE") }),
  );
}

const refresh = () => Promise.resolve();

beforeEach(() => {
  state.pathname = "/es/home";
  state.context = null;
});

describe("the workspace gate (spec 041 FR-012 to FR-015)", () => {
  it("shows the page while the account loads and once it has a workspace", () => {
    state.context = { me: null, failed: false, refresh };
    expect(gate()).toContain("PAGE");
    state.context = {
      me: me({ memberships: [MEMBERSHIP], lastWorkspaceId: MEMBERSHIP.workspaceId }),
      failed: false,
      refresh,
    };
    expect(gate()).toContain("PAGE");
  });

  it("gives staff with no workspace «Ir a Administración» first, then «Crear espacio»", () => {
    state.context = { me: me({ isStaff: true }), failed: false, refresh };
    const html = gate();
    expect(html).not.toContain("PAGE");
    expect(html).toContain("Todavía no tienes propiedades aquí");
    expect(html).toContain("Entraste como administrador de Guidesk.");
    expect(html).toMatch(
      /<a href="\/es\/admin" class="button button-primary">Ir a Administración<\/a><button type="button" class="button button-secondary">Crear espacio<\/button>/,
    );
    expect(html).not.toContain("/es/provider");
  });

  it("gives anyone else «Crear espacio» as the main action, with no admin button or sentence", () => {
    state.context = { me: me({}), failed: false, refresh };
    const html = gate();
    expect(html).toContain('class="button button-primary">Crear espacio</button>');
    expect(html).not.toContain("Administración");
    expect(html).not.toContain("administrador");
    expect(html).toContain("Para manejar propiedades, crea un espacio de trabajo.");
  });

  it("adds the business panel for a business access", () => {
    state.context = { me: me({ hasProviderAccess: true }), failed: false, refresh };
    expect(gate()).toContain(
      '<a href="/es/provider" class="button button-secondary">Ir al panel de comercio</a>',
    );
  });

  it("keeps «Mi cuenta», «Seguridad» and /start open with no workspace", () => {
    state.context = { me: me({ isStaff: true }), failed: false, refresh };
    for (const path of ["/es/settings/account", "/es/settings/security", "/es/start"]) {
      state.pathname = path;
      expect(gate(), path).toContain("PAGE");
    }
  });

  it("says the account failed to load, with a retry, instead of looking like no workspace", () => {
    state.context = { me: null, failed: true, refresh };
    const html = gate();
    expect(html).toContain('role="alert"');
    expect(html).toContain("No pudimos cargar tu cuenta.");
    expect(html).toContain("Reintentar");
    expect(html).not.toContain("Todavía no tienes propiedades aquí");
  });

  it("marks the shell so the menu keeps only the person's own pages", () => {
    state.context = { me: me({}), failed: false, refresh };
    expect(render(createElement(ShellFrame, null, "x"))).toContain('data-workspace="none"');
    state.context = {
      me: me({ memberships: [MEMBERSHIP], lastWorkspaceId: MEMBERSHIP.workspaceId }),
      failed: false,
      refresh,
    };
    expect(render(createElement(ShellFrame, null, "x"))).not.toContain("data-workspace");
    state.context = { me: null, failed: false, refresh };
    expect(render(createElement(ShellFrame, null, "x"))).not.toContain("data-workspace");
  });
});

// Spec 046 FR-C31 to FR-C33: a Guidesk staff member inside a client's account.
describe("support mode", () => {
  const SUPPORT = {
    workspaceId: MEMBERSHIP.workspaceId,
    workspaceName: "Casas de prueba",
    expiresAt: new Date(Date.now() + 58 * 60_000 - 1_000).toISOString(),
  };
  const staff = () => me({ isStaff: true, support: SUPPORT });

  it("marks the shell for the support menu, never as an account without a workspace", () => {
    state.context = { me: staff(), failed: false, refresh };
    const shell = render(createElement(ShellFrame, null, "x"));
    expect(shell).toContain("data-support");
    expect(shell).not.toContain("data-workspace");
  });

  it("opens the pages support may use and shows not found on the others", () => {
    state.context = { me: staff(), failed: false, refresh };
    state.pathname = `/es/properties/${MEMBERSHIP.workspaceId}/guide`;
    expect(gate()).toContain("PAGE");
    state.pathname = "/es/calendar";
    const closed = gate();
    expect(closed).not.toContain("PAGE");
    expect(closed).toContain(es.errors.not_found);
  });

  it("shows «Se terminó el tiempo de soporte.» once the time is over", () => {
    state.context = {
      me: me({
        isStaff: true,
        support: { ...SUPPORT, expiresAt: new Date(Date.now() - 1).toISOString() },
      }),
      failed: false,
      refresh,
    };
    state.pathname = "/es/properties";
    const ended = gate();
    expect(ended).toContain(es.support.ended);
    expect(ended).toContain(`/es/admin/accounts?account=${MEMBERSHIP.workspaceId}`);
    expect(ended).not.toContain("PAGE");
  });

  it("names the account and the minutes left in the banner, with «Salir»", () => {
    state.context = { me: staff(), failed: false, refresh };
    const banner = render(createElement(SupportBanner, { locale: "es" }));
    expect(banner).toContain("<strong>Casas de prueba</strong>");
    expect(banner).toContain("quedan 58 min");
    expect(banner).toContain(">Salir<");
    state.context = { me: me({}), failed: false, refresh };
    expect(render(createElement(SupportBanner, { locale: "es" }))).toBe("");
  });
});
