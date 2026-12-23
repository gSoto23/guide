"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ProviderAccess, ProviderBusiness, ProviderMe } from "@guidesk/contracts";
import { ApiError, apiFetch } from "@/lib/api";
import { loadAuthClient } from "@/lib/auth-client";
import { businessPath, PROVIDER_ME_PATH } from "@/lib/provider/api";
import { chooseAccess, readChosenBusiness, rememberChosenBusiness } from "@/lib/provider/business";
import { rememberReturnTo } from "@/lib/sign-in-email";
import { LoadingSkeleton } from "../loading-skeleton";
import { ProviderContext, type ProviderContextValue } from "./provider-context";
import { ProviderShell } from "./provider-shell";
import { leaveSignedOut } from "@/lib/full-load";

type GateState =
  | { kind: "loading" }
  | { kind: "no_access" }
  | { kind: "error" }
  | {
      kind: "ready";
      accesses: ProviderAccess[];
      access: ProviderAccess;
      business: ProviderBusiness;
      person: { name: string; email: string };
      contactEmail: string | null;
    };

/**
 * The provider panel's door (spec 029 FR-002, FR-003, FR-005, research R12): nothing of the panel
 * renders until the API lists the person's accesses. Signed out, the page remembers where it was
 * and opens the provider sign-in; with no access it says so; a pending access sees the welcome
 * once, from the panel's home.
 */
export function ProviderGate({ locale, children }: { locale: string; children: ReactNode }) {
  const t = useTranslations("provider.gate");
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<GateState>({ kind: "loading" });
  const [chosen, setChosen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const me = await apiFetch<ProviderMe>(PROVIDER_ME_PATH);
      const access = chooseAccess(me.accesses, chosen ?? readChosenBusiness());
      if (!access) {
        setState({ kind: "no_access" });
        return;
      }
      rememberChosenBusiness(access.businessId);
      const business = await apiFetch<ProviderBusiness>(businessPath(access.businessId));
      setState({
        kind: "ready",
        accesses: me.accesses,
        access,
        business,
        person: me.person,
        contactEmail: me.contactEmail,
      });
    } catch (error) {
      if (error instanceof ApiError && error.problem.status === 401) {
        rememberReturnTo(window.location.pathname);
        leaveSignedOut(`/${locale}/provider/sign-in`);
        return;
      }
      setState({ kind: "error" });
    }
  }, [chosen, locale, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const ready = state.kind === "ready" ? state : null;
  // The welcome shows once per access, from the panel's home only, so a guest's QR link still
  // opens its result (FR-004).
  useEffect(() => {
    if (ready && !ready.access.welcomed && pathname === `/${locale}/provider`) {
      router.replace(`/${locale}/provider/welcome`);
    }
  }, [locale, pathname, ready, router]);

  const value = useMemo<ProviderContextValue | null>(
    () =>
      ready && {
        locale,
        accesses: ready.accesses,
        access: ready.access,
        business: ready.business,
        person: ready.person,
        contactEmail: ready.contactEmail,
        switchBusiness: (businessId, { path = "/provider", replace = false } = {}) => {
          rememberChosenBusiness(businessId);
          setChosen(businessId);
          if (replace) router.replace(`/${locale}${path}`);
          else router.push(`/${locale}${path}`);
        },
        refresh: load,
      },
    [load, locale, ready, router],
  );

  async function otherEmail() {
    await (await loadAuthClient()).signOut();
    leaveSignedOut(`/${locale}/provider/sign-in`);
  }

  if (value) {
    return (
      <ProviderContext.Provider value={value}>
        <ProviderShell>{children}</ProviderShell>
      </ProviderContext.Provider>
    );
  }
  return (
    <main className="provider-door">
      {state.kind === "loading" ? <LoadingSkeleton label={t("loading")} /> : null}
      {state.kind === "no_access" ? (
        <div className="card">
          <h1>{t("noAccessTitle")}</h1>
          <p>{t("noAccessBody")}</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void otherEmail()}
          >
            {t("otherEmail")}
          </button>
        </div>
      ) : null}
      {state.kind === "error" ? (
        <div className="card" role="alert">
          <p>{t("error")}</p>
          <button type="button" className="button button-secondary" onClick={() => void load()}>
            {t("retry")}
          </button>
        </div>
      ) : null}
    </main>
  );
}
