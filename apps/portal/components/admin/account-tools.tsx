"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AdminSettings, DemoAccountResult } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useSubmissionKey } from "@/lib/admin/submission-key";
import { problemOf } from "@/lib/properties-api";
import { useAdminWrite } from "./admin-actions";
import { useAdminMe } from "./admin-gate";

/** «Ayuda con IA por propiedad» (spec 027 FR-036): a whole number from 1 to 1 000 a month. */
function AiHelpCapField() {
  const t = useTranslations("admin.accounts.tools");
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const id = useId();
  const [current, setCurrent] = useState<number | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    apiFetch<AdminSettings>("/api/v1/admin/settings")
      .then((settings) => {
        setCurrent(settings.aiHelpMonthlyCap);
        setValue(String(settings.aiHelpMonthlyCap));
      })
      .catch((caught: unknown) => {
        const code = problemOf(caught)?.code;
        setMessage({ ok: false, text: errorsT(code === "network" ? "network" : "internal_error") });
      });
  }, [errorsT]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = value.trim();
    const cap = /^\d{1,4}$/.test(text) ? Number(text) : NaN;
    if (!(cap >= 1 && cap <= 1000)) {
      setMessage({ ok: false, text: t("capRule") });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await write(() =>
        apiFetch<AdminSettings>("/api/v1/admin/settings", {
          method: "PUT",
          body: { aiHelpMonthlyCap: cap },
        }),
      );
      if (!saved) return;
      setCurrent(saved.aiHelpMonthlyCap);
      setMessage({ ok: true, text: t("capSaved", { cap: saved.aiHelpMonthlyCap }) });
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "";
      setMessage({
        ok: false,
        text: code && errorsT.has(code) ? errorsT(code) : errorsT("internal_error"),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
      <label htmlFor={`${id}-cap`}>{t("cap")}</label>
      <p className="muted" id={`${id}-cap-help`}>
        {current === null ? t("capLoading") : t("capHelp", { cap: current })}
      </p>
      <div className="field-row">
        <input
          id={`${id}-cap`}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          aria-describedby={`${id}-cap-help`}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="submit" className="button" disabled={busy || current === null}>
          {busy ? t("saving") : t("capSave")}
        </button>
      </div>
      <p
        role="status"
        className={
          message ? `alert ${message.ok ? "alert-success" : "alert-error"}` : "visually-hidden"
        }
      >
        {message?.text}
      </p>
    </form>
  );
}

/**
 * «Cuenta de demostración» (spec 027 FR-035): for an existing account with a verified email, never
 * on production. The result lists the guide links only: no door code, no stay link.
 */
function DemoAccountForm() {
  const t = useTranslations("admin.accounts.tools");
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const submission = useSubmissionKey();
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<DemoAccountResult | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+$/.test(email.trim())) {
      setMessage(t("demoEmailRule"));
      return;
    }
    setBusy(true);
    setMessage(null);
    setResult(null);
    try {
      const body = { email: email.trim() };
      // A retry after a lost answer reuses the key, so one demo workspace is made.
      const made = await write(() =>
        apiFetch<DemoAccountResult>("/api/v1/admin/accounts/demo", {
          method: "POST",
          body,
          headers: submission.headersFor(body),
        }),
      );
      if (!made) return;
      submission.reset();
      setResult(made);
      setEmail("");
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "";
      setMessage(
        t.has(`demoErrors.${code}`)
          ? t(`demoErrors.${code}`)
          : errorsT.has(code)
            ? errorsT(code)
            : errorsT("internal_error"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
      <label htmlFor={`${id}-email`}>{t("demo")}</label>
      <p className="muted" id={`${id}-help`}>
        {t("demoHelp")}
      </p>
      <div className="field-row">
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="off"
          value={email}
          aria-describedby={`${id}-help`}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button type="submit" className="button" disabled={busy}>
          {busy ? t("demoCreating") : t("demoCreate")}
        </button>
      </div>
      <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
        {message}
      </p>
      {result ? (
        <div className="alert alert-success" role="status">
          <p>{t("demoCreated", { name: result.workspaceName })}</p>
          <ul>
            {result.guides.map((guide) => (
              <li key={guide.url}>
                <a href={guide.url} target="_blank" rel="noreferrer">
                  {t("demoGuide", { name: guide.name })}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </form>
  );
}

/** «Límites y herramientas» (A7): the AI-help cap and, off production, demo accounts. */
export function AccountTools() {
  const t = useTranslations("admin.accounts.tools");
  const me = useAdminMe();
  const id = useId();
  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      <AiHelpCapField />
      {me?.demoAllowed ? <DemoAccountForm /> : null}
      <p className="muted">{t("replaces")}</p>
    </section>
  );
}
