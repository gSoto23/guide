"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { OpenSession, OpenSessions as OpenSessionList } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useDeviceName } from "@/lib/device-name";
import { timeSince } from "@/lib/extras";
import { displayLocation } from "@/lib/location";
import { useStepUp } from "@/lib/use-step-up";
import type { SectionNotice } from "./section-message";
import { LoadFailedRow, MoreRow, SettingGroup, SettingRow } from "./setting-rows";

const PATH = "/api/v1/me/sessions";
/** This device and the most recent one, before «Ver las restantes». */
const SHOWN = 2;

/**
 * «Sesiones abiertas» (spec 001 FR-013, spec 036a FR-032, spec 038 FR-050 to FR-053): the API's
 * own list, whatever the age of the sign-in. Closing one, or all the others, asks for the identity
 * step. While it loads, or when it can't, the group says so.
 */
export function OpenSessions({
  locale,
  onMessage,
}: {
  locale: string;
  onMessage: (message: SectionNotice | null) => void;
}) {
  const t = useTranslations("security");
  const common = useTranslations("common");
  const nameOf = useDeviceName();
  const { run, dialog } = useStepUp();
  const [sessions, setSessions] = useState<OpenSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setFailed(false);
    try {
      setSessions((await apiFetch<OpenSessionList>(PATH, { signal })).sessions);
    } catch {
      if (signal?.aborted) return;
      setSessions(null);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function close(path: string, done: string) {
    onMessage(null);
    try {
      // `undefined` is a cancelled identity step; the API's own answer is empty too.
      const closed = await run(() => apiFetch(path, { method: "DELETE" }).then(() => true));
      if (!closed) return;
      onMessage({ kind: "success", text: done });
    } catch {
      onMessage({ kind: "error", text: t("closeFailed") });
    }
    await load();
  }

  const list = sessions ?? [];
  const hidden = list.length - SHOWN;
  return (
    <>
      {/* Spec 036a FR-032 (M-19): the bulk action first, then this device and the others. */}
      <SettingGroup
        title={t("sessionsTitle")}
        action={
          list.some((session) => !session.current) ? (
            <button
              type="button"
              className="button button-link"
              onClick={() => void close(PATH, t("othersClosed"))}
            >
              {t("signOutOthers")}
            </button>
          ) : null
        }
      >
        {failed ? (
          <LoadFailedRow title={t("sessionsFailed")} onRetry={() => void load()} />
        ) : sessions ? null : (
          <SettingRow title={common("loading")} />
        )}
        {(all ? list : list.slice(0, SHOWN)).map((session) => {
          const device = nameOf(session);
          return (
            <SettingRow
              key={session.id}
              title={device}
              value={[
                session.approxLocation ? displayLocation(session.approxLocation) : null,
                t("lastActive", { when: timeSince(locale, session.lastActiveAt) }),
              ]
                .filter(Boolean)
                .join(" · ")}
              action={
                session.current ? (
                  <span className="badge badge-success">{t("thisDevice")}</span>
                ) : (
                  <button
                    type="button"
                    className="button button-link"
                    aria-label={t("signOutDeviceName", { device })}
                    onClick={() =>
                      void close(
                        `${PATH}/${encodeURIComponent(session.id)}`,
                        t("sessionClosed", { device }),
                      )
                    }
                  >
                    {t("signOutDevice")}
                  </button>
                )
              }
            />
          );
        })}
        {hidden > 0 ? (
          <MoreRow
            title={all ? t("fewerSessions") : t("moreSessions", { count: hidden })}
            onClick={() => setAll((current) => !current)}
          />
        ) : null}
      </SettingGroup>
      {dialog}
    </>
  );
}
