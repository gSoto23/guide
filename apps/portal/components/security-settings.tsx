"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "./shell/page-header";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { loadAuthClient, usePreloadAuthClient } from "@/lib/auth-client";
import { timeSince } from "@/lib/extras";
import { displayLocation } from "@/lib/location";
import { formatDay } from "@/lib/plan";
import { deviceName, orderSessions } from "@/lib/security-sessions";
import type { StepUpMethod } from "@/lib/step-up";
import { useMe } from "@/lib/use-me";
import { useConfirm } from "./confirm-dialog";
import { StepUpDialog } from "./step-up-dialog";
import { LoadingSkeleton } from "./loading-skeleton";
import { SignOutButton } from "./shell/sign-out-button";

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

/** Passkeys, authenticator app, recovery codes, and sessions (FR-008 to FR-013, T062). */
export function SecuritySettings({ locale }: { locale: string }) {
  const t = useTranslations("security");
  const nav = useTranslations("settings");
  const router = useRouter();
  const ask = useConfirm();
  const me = useMe(locale);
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
  const [message, setMessage] = useState<string | null>(null);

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
    if (me) void refresh();
  }, [me, refresh]);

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
          await refresh();
        },
      });
      return;
    }
    await onDone(result);
    await refresh();
  }

  async function addPasskey() {
    await withStepUp(
      async () => (await loadAuthClient()).passkey.addPasskey({ name: t("passkeyDefaultName") }),
      (result) => setMessage(result?.error ? t("passkeyAddFailed") : t("passkeyAdded")),
    );
  }

  async function startTotp() {
    await withStepUp(
      async () => (await loadAuthClient()).twoFactor.enable({}),
      (result) => {
        if (result.error || !result.data || !("totpURI" in result.data)) {
          setMessage(t("totpFailed"));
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
      setMessage(t("totpFailed"));
      return;
    }
    setTotpSetup(null);
    setMessage(t("totpEnabled"));
    router.refresh();
  }

  if (!me) {
    return <LoadingSkeleton label={t("loading")} />;
  }

  return (
    <>
      <PageHeader back={{ href: `/${locale}/settings`, label: nav("back") }} title={t("title")} />
      {/* The log had its own card in the old settings hub (spec 032c FR-018). */}
      <p>
        <Link className="link-row" href={`/${locale}/settings/security-log`}>
          {t("logLink")}
          <span aria-hidden="true"> ›</span>
        </Link>
      </p>
      {me.requiresMfaIn.length > 0 && !me.mfa.enabled ? (
        <p className="alert alert-error" role="alert">
          {t("mfaRequired")}
        </p>
      ) : null}

      <section className="card" aria-labelledby="passkeys-title">
        <h2 id="passkeys-title">{t("passkeysTitle")}</h2>
        <p className="muted">{t("passkeysBody")}</p>
        <ul className="security-list">
          {passkeys.map((key) => (
            <li key={key.id} className="security-row">
              <div>
                <p className="security-row-name">{key.name || t("passkeyDefaultName")}</p>
                {key.createdAt ? (
                  <p className="muted">
                    {t("passkeyAddedOn", { date: formatDay(locale, iso(key.createdAt)) })}
                  </p>
                ) : null}
              </div>
              {/* Spec 035 FR-003: removing a passkey is destructive, so it is red and confirmed. */}
              <button
                type="button"
                className="button button-danger-quiet button-small"
                onClick={async () => {
                  const confirmed = await ask({
                    title: t("removePasskeyConfirm", {
                      name: key.name ?? t("passkeyDefaultName"),
                    }),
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
            </li>
          ))}
        </ul>
        <button type="button" className="button button-secondary" onClick={() => void addPasskey()}>
          {t("addPasskey")}
        </button>
      </section>

      <section className="card" aria-labelledby="totp-title">
        <h2 id="totp-title">{t("totpTitle")}</h2>
        {totpSetup ? (
          <>
            <p>{t("totpSecret")}</p>
            <code>{totpSetup.secret}</code>
            <p>{t("backupCodes")}</p>
            <ul>
              {totpSetup.backupCodes.map((c) => (
                <li key={c}>
                  <code>{c}</code>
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
              onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <button
              type="button"
              className="button button-primary"
              onClick={() => void confirmTotp()}
            >
              {t("confirm")}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void startTotp()}
          >
            {t("enableTotp")}
          </button>
        )}
      </section>

      <section className="card" aria-labelledby="sessions-title">
        <h2 id="sessions-title">{t("sessionsTitle")}</h2>
        {/* Spec 036a FR-032 (M-19): the bulk action first, then this device and the others. */}
        {sessions.some((s) => s.token !== currentToken) ? (
          <button
            type="button"
            className="button button-secondary"
            onClick={() =>
              void withStepUp(async () => (await loadAuthClient()).revokeOtherSessions())
            }
          >
            {t("signOutOthers")}
          </button>
        ) : null}
        <ul className="security-list">
          {orderSessions(sessions, currentToken).map((s) => (
            <li key={s.id} className="security-row">
              <div>
                <p className="security-row-name">
                  {deviceName(s, {
                    device: (browser, os) => t("device", { browser, os }),
                    browser: t("browser"),
                    unknown: t("unknownDevice"),
                  })}
                  {s.token === currentToken ? (
                    <span className="badge badge-neutral">{t("thisDevice")}</span>
                  ) : null}
                </p>
                <p className="muted">
                  {[
                    s.approxLocation ? displayLocation(s.approxLocation) : null,
                    s.updatedAt
                      ? t("lastActive", { when: timeSince(locale, iso(s.updatedAt)) })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {s.token !== currentToken ? (
                <button
                  type="button"
                  className="button button-link"
                  onClick={() =>
                    void withStepUp(async () =>
                      (await loadAuthClient()).revokeSession({ token: s.token }),
                    )
                  }
                >
                  {t("signOutDevice")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <SignOutButton locale={locale} className="button button-link" />

      {message ? (
        <p className="alert alert-info" role="status">
          {message}
        </p>
      ) : null}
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
