"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { BillingStart } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { startMonths } from "@/lib/admin/accounts";
import { problemOf } from "@/lib/properties-api";
import { formatLongDay, formatMonth } from "@/lib/provider/format";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";

/** The 1st of the next month, when a month is charged. */
function chargedOn(month: string): string {
  const [year, index] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 10);
}

/**
 * «Empezar a cobrar desde» (spec 034b B1, FR-018): the first month the plans are charged, or none.
 * Every save has a note and needs the passkey. In Cuentas' «Cobros y límites» (spec 039 drawing 08).
 */
export function BillingStartForm({ locale }: { locale: string }) {
  const t = useTranslations("admin.collections.planStart");
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const checkAccess = useAdminAccessCheck();
  const id = useId();
  const [start, setStart] = useState<BillingStart | null>(null);
  const [month, setMonth] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    apiFetch<BillingStart>("/api/v1/admin/billing-start")
      .then((found) => {
        if (!live) return;
        setStart(found);
        setMonth(found.firstMonth ?? "");
      })
      .catch((caught: unknown) => {
        if (!live) return;
        setMessage({ ok: false, text: t("loadFailed") });
        void checkAccess(caught);
      });
    return () => {
      live = false;
    };
  }, [t, checkAccess]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (note.trim().length === 0) {
      setMessage({ ok: false, text: t("noteRule") });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await write(() =>
        apiFetch<BillingStart>("/api/v1/admin/billing-start", {
          method: "PUT",
          body: { firstMonth: month || null, note: note.trim() },
        }),
      );
      if (!saved) return;
      setStart(saved);
      setNote("");
      setMessage({ ok: true, text: t("saved") });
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
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t("title")}</h3>
      {start ? (
        <>
          <p>
            {start.firstMonth
              ? t("on", {
                  month: formatMonth(locale, start.firstMonth),
                  date: formatLongDay(locale, chargedOn(start.firstMonth)),
                })
              : t("off")}
          </p>
          <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
            <div className="field-row">
              <label>
                {t("label")}
                <select
                  value={month}
                  aria-describedby={`${id}-help`}
                  onChange={(event) => setMonth(event.target.value)}
                >
                  <option value="">{t("none")}</option>
                  {startMonths(start.earliestMonth, start.firstMonth).map((option) => (
                    <option key={option} value={option}>
                      {formatMonth(locale, option)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("note")}
                <input
                  maxLength={200}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
            </div>
            <p className="muted" id={`${id}-help`}>
              {t("help")}
            </p>
            <div className="actions">
              <button type="submit" className="button" disabled={busy}>
                {busy ? t("saving") : t("save")}
              </button>
            </div>
          </form>
        </>
      ) : null}
      <p
        role="status"
        className={
          message ? `alert ${message.ok ? "alert-success" : "alert-error"}` : "visually-hidden"
        }
      >
        {message?.text}
      </p>
    </section>
  );
}
