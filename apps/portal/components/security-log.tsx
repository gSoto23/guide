"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { SecurityEventPage, SecurityEventView } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useMeContext } from "@/lib/me-context";
import { SecurityEventRow } from "./settings/security-event-row";
import { SettingRows } from "./settings/setting-rows";
import { PageHeader } from "./shell/page-header";

type Tab = "workspace" | "mine";

/**
 * Security log viewer (FR-030, T099): the workspace's events and the user's own account events,
 * every one with its own time, under plain names (founder 2026-12-16).
 */
export function SecurityLog({ locale }: { locale: string }) {
  const t = useTranslations("settings.log");
  const context = useMeContext();
  const me = context?.me ?? null;
  const workspaceId = me?.lastWorkspaceId ?? null;
  const role = me?.memberships.find((m) => m.workspaceId === workspaceId)?.role;
  const canSeeWorkspace = role === "owner" || role === "admin";
  const [tab, setTab] = useState<Tab>("workspace");
  const [events, setEvents] = useState<SecurityEventView[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);

  const path =
    tab === "workspace" && workspaceId
      ? `/api/v1/workspaces/${workspaceId}/security-events`
      : "/api/v1/me/security-events";

  const load = useCallback(
    async (after: string | null) => {
      const page = await apiFetch<SecurityEventPage>(
        `${path}?limit=50${after ? `&cursor=${after}` : ""}`,
      );
      setEvents((current) => (after ? [...current, ...page.events] : page.events));
      setCursor(page.nextCursor);
    },
    [path],
  );

  useEffect(() => {
    if (!me) return;
    if (tab === "workspace" && !canSeeWorkspace) {
      setEvents([]);
      setCursor(null);
      return;
    }
    void load(null).catch(() => undefined);
  }, [me, tab, canSeeWorkspace, load]);

  if (!me) return <p className="muted">{t("title")}…</p>;

  return (
    <>
      <PageHeader
        back={{ href: `/${locale}/settings/security`, label: t("back") }}
        title={t("title")}
      />
      <div role="group" aria-label={t("title")} className="segmented">
        {(["workspace", "mine"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={tab === option}
            className="button"
            onClick={() => setTab(option)}
          >
            {option === "workspace" ? t("workspaceTab") : t("mineTab")}
          </button>
        ))}
      </div>
      {tab === "workspace" && !canSeeWorkspace ? (
        <p className="alert alert-info" role="status">
          {t("noAccess")}
        </p>
      ) : events.length === 0 ? (
        <p className="muted">{t("empty")}</p>
      ) : (
        <SettingRows label={t("title")}>
          {events.map((event) => (
            <SecurityEventRow
              key={event.id}
              locale={locale}
              event={event}
              withActor={tab === "workspace"}
            />
          ))}
        </SettingRows>
      )}
      {cursor ? (
        <button type="button" className="button button-secondary" onClick={() => void load(cursor)}>
          {t("more")}
        </button>
      ) : null}
    </>
  );
}
