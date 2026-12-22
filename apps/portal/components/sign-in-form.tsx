"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { loadAuthClient, usePreloadAuthClient } from "@/lib/auth-client";
import { isEmail } from "@/lib/email";
import { enterSignedIn } from "@/lib/full-load";
import {
  forgetProviderReturnTo,
  markSignInEntry,
  readReturnTo,
  rememberReturnTo,
  rememberSignInEmail,
} from "@/lib/sign-in-email";
import { Icon, key } from "@guidesk/ui";

const never = () => () => {};

/**
 * False in the server's page and true once the page's script runs. Until then a submit would
 * reload the page and lose the address, so «Enviarme un código» waits for it.
 */
function useScriptReady(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}

/**
 * Sign-in and sign-up in one screen: Google, passkey, or an email code (spec 001 FR-001, T043).
 * The provider variant (spec 029 FR-002) has the business copy, no passkey, and comes back to the
 * panel page that sent the person here.
 */
export function SignInForm({
  locale,
  variant = "host",
  toAdmin = false,
}: {
  locale: string;
  variant?: "host" | "provider";
  /** From an administrator's invitation (spec 039): come back to the admin after signing in. */
  toAdmin?: boolean;
}) {
  const t = useTranslations("auth");
  const provider = useTranslations("provider.signIn");
  const errors = useTranslations("errors");
  const isProvider = variant === "provider";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Spec 036b FR-023 (P-05): once the script runs the button stays enabled; an incomplete address
  // says why inline.
  const ready = useScriptReady();
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  usePreloadAuthClient();
  // After an invitation link, come back to it to accept (FR-020); otherwise /start decides
  // between onboarding and the last-used workspace (FR-024). The provider page goes to the panel.
  const home = isProvider ? `/${locale}/provider` : `/${locale}/start`;
  const next = () => readReturnTo() ?? home;

  // The email code finishes on the shared verify page, which reads the stored return path.
  // The host page drops a panel page remembered earlier in this tab (spec 029 FR-003).
  useEffect(() => {
    if (!isProvider) forgetProviderReturnTo();
    else if (!readReturnTo()) rememberReturnTo(`/${locale}/provider`);
    if (toAdmin) rememberReturnTo(`/${locale}/admin`);
  }, [isProvider, locale, toAdmin]);

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    // An address typed before the script ran is in the field, not yet in the state.
    const typed = input.current?.value ?? email;
    if (typed !== email) setEmail(typed);
    const address = typed.trim();
    if (!isEmail(address)) {
      setInvalid(true);
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const [authClient] = await Promise.all([loadAuthClient(), markSignInEntry(variant)]);
    const { error: failure } = await authClient.emailOtp.sendVerificationOtp({
      email: address,
      type: "sign-in",
    });
    setBusy(false);
    if (failure) {
      setError(failure.status === 429 ? errors("rate_limited") : errors("internal_error"));
      return;
    }
    rememberSignInEmail(address);
    router.push(`/${locale}/verify`);
  }

  async function google() {
    setError(null);
    const [authClient] = await Promise.all([loadAuthClient(), markSignInEntry(variant)]);
    await authClient.signIn.social({ provider: "google", callbackURL: next() });
  }

  async function passkey() {
    setError(null);
    const result = await (await loadAuthClient()).signIn.passkey();
    if (result?.error) {
      setError(t("passkeyFailed"));
      return;
    }
    enterSignedIn(next());
  }

  return (
    <>
      {isProvider ? <p className="auth-eyebrow">{provider("brand")}</p> : null}
      <h1>{isProvider ? provider("title") : t("title")}</h1>
      <p className="muted">{isProvider ? provider("subtitle") : t("subtitle")}</p>

      <button type="button" className="button button-secondary" onClick={google}>
        <img src="/brand/google-g.svg" alt="" width={18} height={18} />
        {t("google")}
      </button>
      {isProvider ? null : (
        <button type="button" className="button button-secondary" onClick={passkey}>
          <Icon data={key} />
          {t("passkey")}
        </button>
      )}

      <div className="divider">{t("or")}</div>

      <form onSubmit={sendCode} noValidate>
        <label htmlFor="email">{t("emailLabel")}</label>
        <input
          ref={input}
          id="email"
          type="email"
          inputMode="email"
          autoComplete={isProvider ? "email" : "email webauthn"}
          required
          value={email}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "email-error" : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            setInvalid(false);
          }}
        />
        {invalid ? (
          <p id="email-error" className="field-error">
            {t("emailInvalid")}
          </p>
        ) : null}
        <button type="submit" className="button button-primary" disabled={busy || !ready}>
          {busy ? t("sending") : t("sendCode")}
        </button>
      </form>

      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      {isProvider ? (
        <>
          <p className="muted">{provider("noAccessYet")}</p>
          <p className="muted">{provider("browserNote")}</p>
        </>
      ) : (
        <p className="muted">{t("noPasswords")}</p>
      )}
    </>
  );
}
