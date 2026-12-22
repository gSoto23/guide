"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, type ReactNode } from "react";
import { ApiError, apiFetch } from "@/lib/api";
import { useStepUp } from "@/lib/use-step-up";

type AdminWrite = <T>(action: () => Promise<T>, body?: string) => Promise<T | undefined>;

interface AdminActions {
  write: AdminWrite;
  checkAccess: (error: unknown) => Promise<void>;
}

const AdminActionsContext = createContext<AdminActions | null>(null);

const runDirectly: AdminWrite = (action) => action();
const noCheck = async (): Promise<void> => {};

/**
 * What every admin screen shares inside the gate (spec 027 review): one passkey dialog for writes
 * the API refuses with `step_up_required` (after the 12-hour window, and on money and access
 * writes after 10 minutes, standards A-03), and the check that sends someone whose staff role was
 * removed back to the host portal (spec Edge Cases).
 */
export function AdminActionsProvider({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const { run, dialog } = useStepUp();

  const checkAccess = useCallback(
    async (error: unknown) => {
      if (!(error instanceof ApiError) || error.problem.code !== "not_found") return;
      try {
        await apiFetch("/api/v1/admin/me");
      } catch (again) {
        if (again instanceof ApiError && again.problem.code === "not_found") {
          router.replace(`/${locale}/start`);
        }
      }
    },
    [locale, router],
  );

  return (
    <AdminActionsContext.Provider value={{ write: run, checkAccess }}>
      {children}
      {dialog}
    </AdminActionsContext.Provider>
  );
}

/**
 * Runs an admin write. When the API asks for the passkey again, shows the dialog, with `body` as
 * its reason when given, and retries; resolves to undefined when the staff member cancels. Outside
 * the gate it just runs the write.
 */
export function useAdminWrite(): AdminWrite {
  return useContext(AdminActionsContext)?.write ?? runDirectly;
}

/** After a failed admin read: a 404 may mean the staff role is gone, which leaves the admin. */
export function useAdminAccessCheck(): (error: unknown) => Promise<void> {
  return useContext(AdminActionsContext)?.checkAccess ?? noCheck;
}
