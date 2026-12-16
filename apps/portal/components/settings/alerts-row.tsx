"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PushStatus } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import {
  currentSubscription,
  deviceLabel,
  pushSupport,
  rememberedSubscriptionId,
  rememberSubscriptionId,
  subscribe,
} from "@/lib/push";
import type { SectionNotice } from "./section-message";
import { MoreRow, SettingRow } from "./setting-rows";

type State =
  "loading" | "unavailable" | "unsupported" | "ios-home-screen" | "blocked" | "off" | "on";

/**
 * Web push on this device (feature 006 US4, FR-015), one row of «Mi cuenta»: turn on, test, turn
 * off, or how to unblock it. Email always arrives. What happened shows at the top (`onMessage`).
 */
export function AlertsRow({ onMessage }: { onMessage: (message: SectionNotice | null) => void }) {
  const t = useTranslations("alerts");
  const errors = useTranslations("errors");
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);

  const load = useCallback(async () => {
    try {
      const loaded = await apiFetch<PushStatus>("/api/v1/me/push");
      setStatus(loaded);
      if (!loaded.available) return setState("unavailable");
      const support = pushSupport();
      if (support !== "supported") return setState(support);
      if (Notification.permission === "denied") return setState("blocked");
      setState((await currentSubscription()) ? "on" : "off");
    } catch {
      setState("unavailable");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function enable() {
    if (!status?.publicKey) return;
    setBusy(true);
    onMessage(null);
    try {
      const subscription = await subscribe(status.publicKey);
      if (subscription === "blocked") {
        setState("blocked");
        return;
      }
      const json = subscription.toJSON() as {
        endpoint: string;
        keys: { p256dh: string; auth: string };
      };
      const created = await apiFetch<{ id: string }>("/api/v1/me/push/subscriptions", {
        method: "POST",
        body: { endpoint: json.endpoint, keys: json.keys, device: deviceLabel() },
      });
      rememberSubscriptionId(created.id);
      setState("on");
      onMessage({ kind: "success", text: t("enabled") });
      await load();
    } catch {
      onMessage({ kind: "error", text: errors("internal_error") });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    onMessage(null);
    try {
      const subscription = await currentSubscription();
      await subscription?.unsubscribe();
      const remembered = rememberedSubscriptionId();
      if (remembered) {
        await apiFetch(`/api/v1/me/push/subscriptions/${remembered}`, { method: "DELETE" }).catch(
          () => undefined,
        );
      }
      rememberSubscriptionId(null);
      setState("off");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    onMessage(null);
    try {
      await apiFetch("/api/v1/me/push/test", { method: "POST" });
      onMessage({ kind: "success", text: t("tested") });
    } catch {
      onMessage({ kind: "error", text: errors("rate_limited") });
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") return <SettingRow title={t("title")} value={t("loading")} />;
  const devices = status?.available ? t("devices", { count: status.devices.length }) : null;
  if (state === "blocked" || state === "ios-home-screen") {
    return (
      <MoreRow
        title={t("title")}
        value={t(state === "blocked" ? "blockedShort" : "iosShort")}
        more={t("howTo")}
        expanded={help}
        onClick={() => setHelp((current) => !current)}
      >
        <p>{t(state === "blocked" ? "blocked" : "ios")}</p>
        <p className="muted">
          {t("body")} {devices}
        </p>
      </MoreRow>
    );
  }
  if (state === "unavailable" || state === "unsupported") {
    return <SettingRow title={t("title")} value={t(state)} />;
  }
  return (
    <SettingRow
      title={t("title")}
      value={state === "on" ? `${t("on")} ${devices ?? ""}` : t("body")}
      action={
        state === "on" ? (
          <>
            <button
              type="button"
              className="button button-link"
              disabled={busy}
              onClick={() => void test()}
            >
              {t("test")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              aria-label={t("disableName")}
              disabled={busy}
              onClick={() => void disable()}
            >
              {t("disable")}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="button button-secondary"
            aria-label={t("enableName")}
            disabled={busy}
            onClick={() => void enable()}
          >
            {t("enable")}
          </button>
        )
      }
    />
  );
}
