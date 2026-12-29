"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { MeResponse } from "@guidesk/contracts";
import { Illustration, welcomeScene } from "@guidesk/ui";
import { useMeContext } from "@/lib/me-context";
import { needsWorkspace } from "@/lib/no-workspace";
import { CreateWorkspaceForm } from "../create-workspace-form";
import { SignOutButton } from "./sign-out-button";
import { SupportGate } from "./support-mode";

/**
 * Whether the account has loaded and belongs to no workspace (`/me` reports no memberships). A staff
 * member inside a client's account for support has that account (spec 046).
 */
function hasNoWorkspace(me: MeResponse | null | undefined): boolean {
  return me ? me.memberships.length === 0 && !me.support : false;
}

/**
 * The shell's frame. With no workspace it is marked, so the menu keeps only «Mi cuenta» and
 * «Seguridad» and drops the switcher (spec 041 FR-012); the lists themselves render on the server.
 */
export function ShellFrame({ children }: { children: ReactNode }) {
  const me = useMeContext()?.me;
  const none = hasNoWorkspace(me);
  return (
    <div
      className="app-shell"
      data-workspace={none ? "none" : undefined}
      data-support={me?.support ? "" : undefined}
    >
      {children}
    </div>
  );
}

/**
 * The page, or what stands in for it (spec 041 FR-012, FR-015): with no workspace, a page that
 * needs one shows the empty state instead of waiting on it forever; when /me fails, the page says
 * so with a retry instead of looking like an account with no workspace.
 */
export function WorkspaceGate({ locale, children }: { locale: string; children: ReactNode }) {
  const context = useMeContext();
  const pathname = usePathname();
  if (context?.failed && !context.me) return <AccountFailed onRetry={context.refresh} />;
  if (context?.me && hasNoWorkspace(context.me) && needsWorkspace(pathname)) {
    return <NoWorkspace locale={locale} me={context.me} />;
  }
  return <SupportGate locale={locale}>{children}</SupportGate>;
}

function AccountFailed({ onRetry }: { onRetry: () => Promise<void> }) {
  const t = useTranslations("noWorkspace");
  const common = useTranslations("common");
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    await onRetry();
    setBusy(false);
  }
  return (
    <main>
      <div className="alert alert-error" role="alert">
        <p>{t("accountFailed")}</p>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => void retry()}
        >
          {common("retry")}
        </button>
      </div>
    </main>
  );
}

/**
 * Drawing 3 of the onboarding round (founder 2026-12-22): staff get «Ir a Administración» first;
 * anyone else, such as someone who left their last workspace, «Crear espacio», with no admin
 * button or sentence; a business access also gets its panel. A new workspace takes the normal
 * first-time path through /start (spec 041 FR-013, FR-014). «Cancelar» goes back to the buttons,
 * with the focus on «Crear espacio»; on a phone the page also offers «Cerrar sesión».
 */
function NoWorkspace({ locale, me }: { locale: string; me: MeResponse }) {
  const t = useTranslations("noWorkspace");
  const context = useMeContext();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  async function created() {
    await context?.refresh();
    router.replace(`/${locale}/start`);
  }

  return (
    <main className="no-workspace">
      <div className="no-workspace-box">
        <Illustration data={welcomeScene} width={200} className="no-workspace-art" />
        <h1>{t("title")}</h1>
        <p className="muted">{me.isStaff ? t("bodyStaff") : t("body")}</p>
        {creating ? (
          <CreateWorkspaceForm
            onCreated={created}
            onCancel={() => {
              setCreating(false);
              setCancelled(true);
            }}
            autoFocus
          />
        ) : (
          <div className="no-workspace-actions">
            {me.isStaff ? (
              <Link className="button button-primary" href={`/${locale}/admin`}>
                {t("toAdmin")}
              </Link>
            ) : null}
            <button
              type="button"
              className={me.isStaff ? "button button-secondary" : "button button-primary"}
              // Back from «Cancelar», the focus returns here rather than to the page's top.
              autoFocus={cancelled}
              onClick={() => setCreating(true)}
            >
              {t("create")}
            </button>
            {me.hasProviderAccess ? (
              <Link className="button button-secondary" href={`/${locale}/provider`}>
                {t("toProvider")}
              </Link>
            ) : null}
          </div>
        )}
        <SignOutButton locale={locale} className="button button-link no-workspace-sign-out" />
      </div>
    </main>
  );
}
