"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AdminMe } from "@guidesk/contracts";
import { ApiError, apiFetch } from "@/lib/api";
import { LoadingSkeleton } from "../loading-skeleton";
import { AdminActionsProvider } from "./admin-actions";
import { AdminFrame } from "./admin-frame";

const StepUpDialog = dynamic(
  () => import("@/components/step-up-dialog").then((module) => module.StepUpDialog),
  { ssr: false },
);

type GateState =
  | { kind: "loading" }
  | { kind: "ready"; me: AdminMe }
  | { kind: "not_found" }
  | { kind: "step_up" }
  | { kind: "passkey" }
  | { kind: "error" };

/** The signed-in staff member; the gate provides it (exported for the component tests). */
export const AdminMeContext = createContext<AdminMe | null>(null);

/** The signed-in staff member, inside the admin frame. */
export function useAdminMe(): AdminMe | null {
  return useContext(AdminMeContext);
}

/**
 * The admin portal's door (spec 027 FR-003, FR-004, research R2): nothing of the admin frame
 * renders until the API confirms staff access. Non-staff get not found; staff without a recent
 * passkey confirm with it first; staff with no passkey are sent to add one.
 */
export function AdminGate({ locale, children }: { locale: string; children: ReactNode }) {
  const t = useTranslations("admin.access");
  const router = useRouter();
  const [state, setState] = useState<GateState>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", me: await apiFetch<AdminMe>("/api/v1/admin/me") });
    } catch (error) {
      const problem = error instanceof ApiError ? error.problem : null;
      if (problem?.status === 401) {
        router.replace(`/${locale}/sign-in`);
      } else if (problem?.code === "not_found") {
        setState({ kind: "not_found" });
      } else if (problem?.code === "step_up_required") {
        setState({ kind: "step_up" });
      } else if (problem?.code === "passkey_required") {
        setState({ kind: "passkey" });
      } else {
        setState({ kind: "error" });
      }
    }
  }, [locale, router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.kind === "not_found") notFound();
  if (state.kind === "ready") {
    return (
      <AdminMeContext.Provider value={state.me}>
        <AdminActionsProvider locale={locale}>
          <AdminFrame locale={locale} me={state.me}>
            {children}
          </AdminFrame>
        </AdminActionsProvider>
      </AdminMeContext.Provider>
    );
  }
  return (
    <main className="admin-door">
      {state.kind === "loading" ? <LoadingSkeleton label={t("loading")} /> : null}
      {/* Spec 036a FR-034 (M-22): only the dialog, so its title isn't repeated behind it. */}
      {state.kind === "step_up" ? (
        <StepUpDialog
          methods={["passkey"]}
          body={t("confirmBody")}
          onDone={() => void load()}
          onCancel={() => router.replace(`/${locale}/start`)}
        />
      ) : null}
      {state.kind === "passkey" ? (
        <div className="card">
          <h1>{t("passkeyTitle")}</h1>
          <p>{t("passkeyBody")}</p>
          <Link className="button" href={`/${locale}/settings/security`}>
            {t("addPasskey")}
          </Link>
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
