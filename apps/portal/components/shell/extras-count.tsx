"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ServiceRequestsWaiting } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";

const WAITING = "guidesk:requests-waiting";

/** Pedidos says its count of requests to approve when it changes, so the menu's follows at once. */
export function announceWaiting(workspaceId: string, count: number): void {
  window.dispatchEvent(new CustomEvent(WAITING, { detail: { workspaceId, count } }));
}

/**
 * The menu's count next to «Extras» (spec 039 review, drawings 17–21): the workspace's requests
 * waiting for an answer, read as «2 por aprobar» as Pedidos's tab says it; nothing when none waits.
 * Read again on each page, and from Pedidos as an answer changes it.
 */
export function ExtrasCount() {
  const workspace = useWorkspace();
  const pathname = usePathname();
  const [waiting, setWaiting] = useState<{ workspaceId: string; count: number } | null>(null);

  useEffect(() => {
    if (!workspace || workspace.pendingDeletion) return;
    const controller = new AbortController();
    workspace.api.get<ServiceRequestsWaiting>("/service-requests/waiting", controller.signal).then(
      (next) => setWaiting({ workspaceId: workspace.workspaceId, count: next.waiting }),
      // The count is a hint: Pedidos itself says what waits.
      () => undefined,
    );
    return () => controller.abort();
  }, [workspace, pathname]);

  useEffect(() => {
    const listener = (event: Event) =>
      setWaiting((event as CustomEvent<{ workspaceId: string; count: number }>).detail);
    window.addEventListener(WAITING, listener);
    return () => window.removeEventListener(WAITING, listener);
  }, []);

  const current =
    workspace && !workspace.pendingDeletion && waiting?.workspaceId === workspace.workspaceId;
  return <WaitingCount count={current ? waiting.count : 0} />;
}

/** «2», read as «2 por aprobar»; nothing when none waits. */
export function WaitingCount({ count }: { count: number }) {
  const t = useTranslations("requests");
  if (count <= 0) return null;
  return (
    <span className="nav-count">
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{t("tabs.waiting", { count })}</span>
    </span>
  );
}
