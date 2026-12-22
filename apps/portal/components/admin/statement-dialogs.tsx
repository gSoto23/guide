"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AdminStatementRow } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { costaRicaToday } from "@/lib/money";
import { problemOf } from "@/lib/properties-api";
import { formatColones, formatMonthChoice, formatShortDay } from "@/lib/provider/format";
import { Modal } from "../modal";
import { useAdminWrite } from "./admin-actions";

const NOTE_MAX = 300;
const KNOWN_PROBLEMS = new Set(["already_paid", "not_paid", "invalid_paid_on", "payout_depends"]);

/** The screen's own text for a refused write, or the generic error. */
function useProblemText() {
  const t = useTranslations("admin.collections.problems");
  const errors = useTranslations("errors");
  return (caught: unknown) => {
    const code = problemOf(caught)?.code ?? "internal_error";
    if (KNOWN_PROBLEMS.has(code)) return t(code as "already_paid");
    return errors.has(code) ? errors(code) : errors("internal_error");
  };
}

interface DialogProps {
  row: AdminStatementRow;
  onDone: (next: AdminStatementRow) => void;
  onCancel: () => void;
}

/**
 * «Marcar pagado» (spec 031 FR-012, FR-013): the day and the method of the business's payment, or
 * of Guidesk's when the total is negative. The API asks for the passkey when the last
 * confirmation is older than 10 minutes, and the shared dialog retries.
 */
export function MarkPaidDialog({
  row,
  onDone,
  onCancel,
  locale,
}: DialogProps & { locale: string }) {
  const t = useTranslations("admin.collections.pay");
  const write = useAdminWrite();
  const problemText = useProblemText();
  const [paidOn, setPaidOn] = useState(costaRicaToday());
  const [method, setMethod] = useState<"transfer" | "sinpe_movil">("sinpe_movil");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const guideskPays = row.totalCrc < 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const next = await write(() =>
        apiFetch<AdminStatementRow>(`/api/v1/admin/statements/${row.id}/payment`, {
          method: "POST",
          body: { paidOn, method },
        }),
      );
      if (next) onDone(next);
      else setBusy(false);
    } catch (caught) {
      setBusy(false);
      setMessage(problemText(caught));
    }
  }

  return (
    <Modal titleId="mark-paid-title" onClose={onCancel}>
      <h2 id="mark-paid-title" tabIndex={-1}>
        {guideskPays
          ? t("titleGuidesk", { name: row.business.name })
          : t("title", { name: row.business.name })}
      </h2>
      <p>{t("body", { amount: formatColones(locale, Math.abs(row.totalCrc)) })}</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label>
          {t("date")}
          <input
            type="date"
            required
            max={costaRicaToday()}
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
          />
        </label>
        <fieldset>
          <legend>{t("method")}</legend>
          {(["sinpe_movil", "transfer"] as const).map((option) => (
            <label key={option} className="checkbox">
              <input
                type="radio"
                name="paid-method"
                value={option}
                checked={method === option}
                onChange={() => setMethod(option)}
              />
              {t(option)}
            </label>
          ))}
        </fieldset>
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button" disabled={busy || paidOn === ""}>
            {t("confirm")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * «Ver» (spec 039 drawing 06): a settled statement's figures, its payment, its simulated invoice
 * reference and its call, with «Deshacer pago» when someone paid (FR-016).
 */
export function StatementDialog({
  row,
  month,
  locale,
  onUndo,
  onClose,
}: {
  row: AdminStatementRow;
  /** The statement's month, `YYYY-MM`. */
  month: string;
  locale: string;
  onUndo: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("admin.collections");
  const money = (amount: number) =>
    amount < 0 ? `−\u00a0${formatColones(locale, -amount)}` : formatColones(locale, amount);
  const facts: [string, string][] = [
    [t("columns.sales"), money(row.salesCrc)],
    [t("columns.commission"), money(row.commissionCrc)],
    [t("columns.credits"), money(-row.creditsCrc)],
    [t("columns.total"), money(row.totalCrc)],
  ];
  if (row.paidOn) {
    facts.push([
      t("viewDialog.payment"),
      row.paidMethod === "transfer" || row.paidMethod === "sinpe_movil"
        ? t("paidLine", {
            date: formatShortDay(locale, row.paidOn),
            method: t(`methods.${row.paidMethod}`),
          })
        : formatShortDay(locale, row.paidOn),
    ]);
  }
  facts.push([t("viewDialog.reference"), row.invoiceReference]);
  if (row.call) {
    facts.push([
      t("viewDialog.call"),
      t("viewDialog.callLine", {
        date: formatShortDay(locale, costaRicaToday(new Date(row.call.at))),
        name: row.call.by,
        note: row.call.note,
      }),
    ]);
  }

  return (
    <Modal titleId="statement-view-title" onClose={onClose}>
      <h2 id="statement-view-title" tabIndex={-1}>
        {row.business.name}
      </h2>
      <p className="muted">{t("viewDialog.month", { month: formatMonthChoice(locale, month) })}</p>
      <dl className="invoice-rows">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">{t("viewDialog.simulated")}</p>
      <div className="actions">
        {row.status === "paid" && row.paidMethod !== "none" ? (
          <button type="button" className="button button-secondary" onClick={onUndo}>
            {t("undo")}
          </button>
        ) : null}
        <button type="button" className="button button-secondary" onClick={onClose}>
          {t("viewDialog.close")}
        </button>
      </div>
    </Modal>
  );
}

/** «Deshacer pago» (FR-016): back to due or overdue; refused once a payout depends on it. */
export function UndoPaymentDialog({ row, onDone, onCancel }: DialogProps) {
  const t = useTranslations("admin.collections.undoDialog");
  const write = useAdminWrite();
  const problemText = useProblemText();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setMessage(null);
    try {
      const next = await write(() =>
        apiFetch<AdminStatementRow>(`/api/v1/admin/statements/${row.id}/payment`, {
          method: "DELETE",
        }),
      );
      if (next) onDone(next);
      else setBusy(false);
    } catch (caught) {
      setBusy(false);
      setMessage(problemText(caught));
    }
  }

  return (
    <Modal titleId="undo-payment-title" onClose={onCancel} className="danger-zone">
      <h2 id="undo-payment-title" tabIndex={-1}>
        {t("title", { name: row.business.name })}
      </h2>
      <p>{t("body")}</p>
      {message ? (
        <p className="alert alert-error" role="alert">
          {message}
        </p>
      ) : null}
      <div className="actions">
        <button
          type="button"
          className="button button-danger"
          disabled={busy}
          onClick={() => void confirm()}
        >
          {t("confirm")}
        </button>
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </Modal>
  );
}

/** «Registrar llamada» (FR-015): who called, when, and a short note. */
export function CallDialog({ row, onDone, onCancel }: DialogProps) {
  const t = useTranslations("admin.collections.callDialog");
  const write = useAdminWrite();
  const problemText = useProblemText();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (note.trim() === "") {
      setMessage(t("required"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const next = await write(() =>
        apiFetch<AdminStatementRow>(`/api/v1/admin/statements/${row.id}/call`, {
          method: "POST",
          body: { note: note.trim() },
        }),
      );
      if (next) onDone(next);
      else setBusy(false);
    } catch (caught) {
      setBusy(false);
      setMessage(problemText(caught));
    }
  }

  return (
    <Modal titleId="call-dialog-title" onClose={onCancel}>
      <h2 id="call-dialog-title" tabIndex={-1}>
        {t("title", { name: row.business.name })}
      </h2>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label>
          {t("note")}
          <textarea
            rows={3}
            maxLength={NOTE_MAX}
            required
            value={note}
            aria-invalid={Boolean(message && note.trim() === "")}
            aria-describedby="call-note-help"
            onChange={(event) => setNote(event.target.value)}
          />
          <span className="muted" id="call-note-help">
            {t("help")}
          </span>
        </label>
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button" disabled={busy}>
            {t("confirm")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
