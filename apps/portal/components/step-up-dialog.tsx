"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/modal";
import { usePreloadAuthClient } from "@/lib/auth-client";
import {
  currentUserId,
  emailStepUp,
  passkeyStepUp,
  requestEmailStepUp,
  totpStepUp,
  type StepUpMethod,
  type StepUpResult,
} from "@/lib/step-up";

/**
 * Re-authentication for sensitive actions (FR-011, T063), as a modal: it opens over the page at
 * any scroll position, and Escape or «Cancelar» cancel the action. While a passkey prompt or a
 * check is under way, its buttons wait and Escape is ignored, so a second tap can't count twice;
 * during the passkey prompt it isn't modal, so a password manager's picker drawn into the page
 * (LastPass) can be clicked. Each failure says what to do next (staging, 2026-12-14).
 */
export function StepUpDialog({
  methods,
  body,
  onDone,
  onCancel,
}: {
  methods: StepUpMethod[];
  /** Why this screen asks, in place of the general line (the admin door, spec 036a FR-034). */
  body?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("security");
  usePreloadAuthClient();
  // Read before the passkey prompt, which must start right on the tap.
  const userId = useRef<string | undefined>(undefined);
  useEffect(() => {
    void currentUserId().then((id) => {
      userId.current = id;
    });
  }, []);
  const [method, setMethod] = useState<StepUpMethod | null>(
    methods.length === 1 ? (methods[0] ?? null) : null,
  );
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  function messageFor(result: Exclude<StepUpResult, { ok: true }>): string {
    switch (result.reason) {
      case "too_many":
        return result.retryAfterSeconds
          ? t("stepUpTooMany", { minutes: Math.ceil(result.retryAfterSeconds / 60) })
          : t("stepUpTooManyLater");
      case "wrong":
        return t("stepUpCodeWrong");
      case "replaced":
        return t("stepUpCodeReplaced");
      case "expired":
        return t("stepUpCodeExpired");
      case "cancelled":
        return t("stepUpPasskeyCancelled");
      default:
        return t("stepUpFailed");
    }
  }

  /** Runs one try at a time; a tap while one is under way does nothing. */
  async function attempt(work: () => Promise<StepUpResult>): Promise<boolean> {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await work();
      if (!result.ok) setError(messageFor(result));
      return result.ok;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function send() {
    if (await attempt(requestEmailStepUp)) {
      setSent(true);
      setCode("");
    }
  }

  async function choose(next: StepUpMethod) {
    setMethod(next);
    if (next === "passkey") {
      if (await attempt(() => passkeyStepUp(userId.current))) onDone();
    }
    if (next === "email_otp" && !sent) await send();
  }

  const waitingForPasskey = busy && method === "passkey";

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await attempt(() => (method === "totp" ? totpStepUp(code) : emailStepUp(code)));
    if (ok) onDone();
  }

  const codeForm = method === "totp" || (method === "email_otp" && sent);

  return (
    <Modal titleId="step-up-title" onClose={onCancel} busy={busy} modal={!waitingForPasskey}>
      <h2 id="step-up-title" tabIndex={-1}>
        {t("stepUpTitle")}
      </h2>
      <p className="muted">{body ?? t("stepUpBody")}</p>
      <div className="step-up-methods">
        {methods.map((m) => (
          <button
            key={m}
            type="button"
            // Spec 036a FR-034 (M-22): a single method is the dialog's main action, until its own
            // code form takes that place.
            className={`button ${methods.length === 1 && !codeForm ? "button-primary" : "button-secondary"}`}
            disabled={busy}
            onClick={() => void choose(m)}
          >
            {t(`methods.${m}`)}
          </button>
        ))}
      </div>
      {waitingForPasskey ? (
        <p className="muted" role="status">
          {t("stepUpPasskeyWaiting")}
        </p>
      ) : null}
      {method === "email_otp" && sent ? (
        <p className="muted" role="status">
          {t("stepUpCodeSent")}{" "}
          <button
            type="button"
            className="button button-link"
            disabled={busy}
            onClick={() => void send()}
          >
            {t("stepUpResend")}
          </button>
        </p>
      ) : null}
      {codeForm ? (
        <form onSubmit={submit}>
          <label htmlFor="step-up-code">{t("codeLabel")}</label>
          <input
            id="step-up-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <button
            type="submit"
            className="button button-primary"
            disabled={busy || code.length !== 6}
          >
            {t("confirm")}
          </button>
        </form>
      ) : null}
      <button type="button" className="button button-link" onClick={onCancel}>
        {t("cancel")}
      </button>
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
