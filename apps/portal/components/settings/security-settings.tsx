"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { SecurityEventPage } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { loadAuthClient, usePreloadAuthClient } from "@/lib/auth-client";
import { timeSince } from "@/lib/extras";
import { displayLocation } from "@/lib/location";
import { useMeContext } from "@/lib/me-context";
import { formatDay } from "@/lib/plan";
import { groupEvents, type EventGroup } from "@/lib/security-events";
import { deviceName, orderSessions } from "@/lib/security-sessions";
import type { StepUpMethod } from "@/lib/step-up";
import { useWorkspace } from "@/lib/use-workspace";
import { useConfirm } from "../confirm-dialog";
import { SignOutButton } from "../shell/sign-out-button";
import { StepUpDialog } from "../step-up-dialog";
import { SectionHeader } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";
import { SecurityEventRow } from "./security-event-row";
import { EditorRow, MoreRow, SettingGroup, SettingRow } from "./setting-rows";

interface PasskeyItem {
  id: string;
  name?: string | null;
  createdAt?: string | Date | null;
}

interface SessionItem {
  id: string;
  token: string;
  userAgent?: string | null;
  deviceLabel?: string | null;
  approxLocation?: string | null;
  updatedAt?: string | Date;
}

const iso = (value: string | Date) => new Date(value).toISOString();

/** What Seguridad shows before «Ver las restantes» and «Ver todo el registro». */
const SESSIONS_SHOWN = 2;
const EVENTS_SHOWN = 3;

/**
 * «Seguridad» in Ajustes (FR-008 to FR-013, T062; founder 2026-12-16): how the person signs in
 * (passkeys, authenticator app and its recovery codes), the open sessions with this device and the
 * most recent one first, and the last entries of the security log: the workspace's for owners and
 * admins, the account's for an invitado.
 */
export function SecuritySettings({ locale }: { locale: string }) {
  const t = useTranslations("security");
  const log = useTranslations("settings.log");
  const ask = useConfirm();
  const context = useMeContext();
  const me = context?.me ?? null;
  const workspace = useWorkspace();
  usePreloadAuthClient();
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentToken, setCurrentToken] = useState<string | null>(null);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; backupCodes: string[] } | null>(
    null,
  );
  const [totpCodeInput, setTotpCodeInput] = useState("");
  const [stepUp, setStepUp] = useState<{
    methods: StepUpMethod[];
    retry: () => Promise<void>;
  } | null>(null);
  const [allSessions, setAllSessions] = useState(false);
  const [events, setEvents] = useState<EventGroup[]>([]);
  const [message, setMessage] = useState<SectionNotice | null>(null);

  const refresh = useCallback(async () => {
    const authClient = await loadAuthClient();
    const [keys, list, current] = await Promise.all([
      authClient.passkey.listUserPasskeys(),
      authClient.listSessions(),
      authClient.getSession(),
    ]);
    setPasskeys((keys.data as PasskeyItem[] | null) ?? []);
    setSessions((list.data as SessionItem[] | null) ?? []);
    setCurrentToken(current.data?.session.token ?? null);
    setTotpEnabled(
      (current.data?.user as { twoFactorEnabled?: boolean | null } | undefined)
        ?.twoFactorEnabled === true,
    );
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logPath = workspace?.canManage
    ? `/api/v1/workspaces/${workspace.workspaceId}/security-events`
    : "/api/v1/me/security-events";
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<SecurityEventPage>(`${logPath}?limit=50`, { signal: controller.signal })
      .then((page) => setEvents(groupEvents(page.events, page.nextCursor !== null)))
      // Without its last entries, the link to the whole log is still there.
      .catch(() => undefined);
    return () => controller.abort();
  }, [logPath]);

  /** Reads the factors again here, and in /me, whose notice asks for one. */
  const reload = async () => {
    await Promise.all([refresh(), context?.refresh()]);
  };

  /**
   * Methods that can re-authenticate for factor changes. Once the user has a passkey or an
   * authenticator app, only those count; an email code alone can't swap factors (T103).
   */
  function factorStepUpMethods(): StepUpMethod[] {
    const second: StepUpMethod[] = [
      ...(passkeys.length > 0 ? (["passkey"] as const) : []),
      ...(totpEnabled ? (["totp"] as const) : []),
    ];
    return second.length > 0 ? second : ["email_otp"];
  }

  /** Runs an action; when re-authentication is required, asks for it and retries. */
  async function withStepUp<T extends { error?: { code?: string; status?: number } | null }>(
    action: () => Promise<T>,
    onDone: (result: T) => Promise<void> | void = () => undefined,
  ) {
    const result = await action();
    const code = result.error?.code;
    if (code === "STEP_UP_REQUIRED" || code === "SECOND_FACTOR_REQUIRED") {
      setStepUp({
        methods: factorStepUpMethods(),
        retry: async () => {
          await onDone(await action());
          await reload();
        },
      });
      return;
    }
    await onDone(result);
    await reload();
  }

  async function addPasskey() {
    await withStepUp(
      async () => (await loadAuthClient()).passkey.addPasskey({ name: t("passkeyDefaultName") }),
      (result) =>
        setMessage(
          result?.error
            ? { kind: "error", text: t("passkeyAddFailed") }
            : { kind: "success", text: t("passkeyAdded") },
        ),
    );
  }

  async function startTotp() {
    await withStepUp(
      async () => (await loadAuthClient()).twoFactor.enable({}),
      (result) => {
        if (result.error || !result.data || !("totpURI" in result.data)) {
          setMessage({ kind: "error", text: t("totpFailed") });
          return;
        }
        const secret = new URL(result.data.totpURI).searchParams.get("secret") ?? "";
        setTotpSetup({ secret, backupCodes: result.data.backupCodes });
      },
    );
  }

  async function confirmTotp() {
    const result = await (await loadAuthClient()).twoFactor.verifyTotp({ code: totpCodeInput });
    if (result.error) {
      setMessage({ kind: "error", text: t("totpFailed") });
      return;
    }
    // Together: the row has no action once the app is on, so the focus goes to the message.
    setTotpEnabled(true);
    setTotpSetup(null);
    setTotpCodeInput("");
    setMessage({ kind: "success", text: t("totpEnabled") });
    await reload();
  }

  if (!me) return null;
  const ordered = orderSessions(sessions, currentToken);
  const shown = allSessions ? ordered : ordered.slice(0, SESSIONS_SHOWN);
  const hidden = ordered.length - SESSIONS_SHOWN;
  const nameOf = (session: SessionItem) =>
    deviceName(session, {
      device: (browser, os) => t("device", { browser, os }),
      browser: t("browser"),
      unknown: t("unknownDevice"),
    });

  return (
    <>
      <SectionHeader locale={locale} section="security" />
      <SectionMessage message={message} />
      {me.requiresMfaIn.length > 0 && !me.mfa.enabled ? (
        <p className="alert alert-error" role="alert">
          {t("mfaRequired")}
        </p>
      ) : null}

      <SettingGroup title={t("signInTitle")}>
        {passkeys.map((key) => {
          const name = key.name || t("passkeyDefaultName");
          return (
            <SettingRow
              key={key.id}
              title={name}
              value={
                key.createdAt
                  ? t("passkeyAddedOn", { date: formatDay(locale, iso(key.createdAt)) })
                  : null
              }
              action={
                // Spec 035 FR-003: removing a passkey is destructive, so it is red and confirmed.
                <button
                  type="button"
                  className="button button-danger-quiet"
                  onClick={async () => {
                    const confirmed = await ask({
                      title: t("removePasskeyConfirm", { name }),
                      action: t("remove"),
                      danger: true,
                    });
                    if (!confirmed) return;
                    void withStepUp(async () =>
                      (await loadAuthClient()).passkey.deletePasskey({ id: key.id }),
                    );
                  }}
                >
                  {t("remove")}
                </button>
              }
            />
          );
        })}
        <MoreRow
          title={passkeys.length > 0 ? t("addAnotherPasskey") : t("addPasskey")}
          value={t("passkeysBody")}
          onClick={() => void addPasskey()}
        />
        <EditorRow
          title={t("totpTitle")}
          value={t(totpEnabled ? "totpOn" : "totpOff")}
          // better-auth refuses a second setup once the app is verified, so there is nothing to offer.
          action={totpEnabled ? undefined : t("enableTotp")}
          open={totpSetup !== null}
          onOpen={() => void startTotp()}
        >
          {totpSetup ? (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void confirmTotp();
              }}
            >
              {/* The focus starts at the key, before the field for the app's code. */}
              <p tabIndex={-1}>{t("totpSecret")}</p>
              <code className="security-code">{totpSetup.secret}</code>
              <p>{t("backupCodes")}</p>
              <ul className="security-codes">
                {totpSetup.backupCodes.map((backup) => (
                  <li key={backup}>
                    <code>{backup}</code>
                  </li>
                ))}
              </ul>
              <label htmlFor="totp-code">{t("codeLabel")}</label>
              <input
                id="totp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={totpCodeInput}
                onChange={(event) =>
                  setTotpCodeInput(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
              <div className="actions">
                <button type="submit" className="button button-primary">
                  {t("confirm")}
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => {
                    setTotpSetup(null);
                    setTotpCodeInput("");
                  }}
                >
                  {t("cancel")}
                </button>
              </div>
            </form>
          ) : null}
        </EditorRow>
      </SettingGroup>

      {/* Spec 036a FR-032 (M-19): the bulk action first, then this device and the others. */}
      <SettingGroup
        title={t("sessionsTitle")}
        action={
          ordered.some((session) => session.token !== currentToken) ? (
            <button
              type="button"
              className="button button-link"
              onClick={() =>
                void withStepUp(async () => (await loadAuthClient()).revokeOtherSessions())
              }
            >
              {t("signOutOthers")}
            </button>
          ) : null
        }
      >
        {shown.map((session) => (
          <SettingRow
            key={session.id}
            title={nameOf(session)}
            value={[
              session.approxLocation ? displayLocation(session.approxLocation) : null,
              session.updatedAt
                ? t("lastActive", { when: timeSince(locale, iso(session.updatedAt)) })
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            action={
              session.token === currentToken ? (
                <span className="badge badge-success">{t("thisDevice")}</span>
              ) : (
                <button
                  type="button"
                  className="button button-link"
                  aria-label={t("signOutDeviceName", { device: nameOf(session) })}
                  onClick={() =>
                    void withStepUp(async () =>
                      (await loadAuthClient()).revokeSession({ token: session.token }),
                    )
                  }
                >
                  {t("signOutDevice")}
                </button>
              )
            }
          />
        ))}
        {hidden > 0 ? (
          <MoreRow
            title={allSessions ? t("fewerSessions") : t("moreSessions", { count: hidden })}
            onClick={() => setAllSessions((current) => !current)}
          />
        ) : null}
      </SettingGroup>

      <SettingGroup title={log("title")}>
        {events.slice(0, EVENTS_SHOWN).map((group) => (
          <SecurityEventRow
            key={group.event.id}
            locale={locale}
            event={group.event}
            count={group.count}
            orMore={group.orMore}
            short
            you={me.user.email}
            withActor={workspace?.canManage === true}
          />
        ))}
        <MoreRow title={t("logLink")} href={`/${locale}/settings/security-log`} />
      </SettingGroup>

      <SignOutButton locale={locale} className="button button-secondary" />

      {stepUp ? (
        <StepUpDialog
          methods={stepUp.methods}
          onCancel={() => setStepUp(null)}
          onDone={() => {
            const retry = stepUp.retry;
            setStepUp(null);
            void retry();
          }}
        />
      ) : null}
    </>
  );
}
