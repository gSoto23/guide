"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AdminSettings } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { problemOf } from "@/lib/properties-api";
import { useAdminWrite } from "./admin-actions";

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

/** «Límites» (A7; in «Cobros y límites» since spec 039 drawing 08): the AI-help cap. */
export function AccountTools() {
  const t = useTranslations("admin.accounts.tools");
  const id = useId();
  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t("title")}</h3>
      <AiHelpCapField />
    </section>
  );
}
