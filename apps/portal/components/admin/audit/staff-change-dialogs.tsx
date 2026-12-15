"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AuditPurchaseDetail } from "@guidesk/contracts";
import {
  AUDIT_NOTE_MAX,
  isPurchaseTotal,
  pointsForPurchase,
  purchaseCommissionCrc,
} from "@guidesk/domain";
import { formatColones } from "@/lib/provider/format";
import { Modal } from "../../modal";
import { useAuditProblemText } from "./audit-dialogs";

/** What «Corregir monto» changes (spec 033b FR-014): the commission and the guest's points. */
export interface CorrectionPreview {
  commissionFrom: number;
  commissionTo: number;
  pointsFrom: number;
  pointsTo: number;
}

/** Each share rounded on its own, as the database does, so the preview matches what is saved. */
export function correctionPreview(
  currentCrc: number,
  newCrc: number,
  rates: AuditPurchaseDetail["commissionRates"],
): CorrectionPreview {
  return {
    commissionFrom: purchaseCommissionCrc(currentCrc, rates.guideskBp, rates.hostBp),
    commissionTo: purchaseCommissionCrc(newCrc, rates.guideskBp, rates.hostBp),
    pointsFrom: pointsForPurchase(currentCrc),
    pointsTo: pointsForPurchase(newCrc),
  };
}

/**
 * The typed new total as whole colones, or null unless it is ₡1 to ₡5 000 000 and differs from the
 * current one (FR-001). Spaces, dots or commas may group thousands («7 500», «7.500», «7,500»);
 * anything else, such as a decimal «12,5», is refused rather than guessed.
 */
export function parseNewTotal(typed: string, currentCrc: number): number | null {
  const text = typed.replace(/₡/g, "").trim();
  const grouped = /^\d{1,3}(?:[\s.,]\d{3})+$/.test(text);
  if (!grouped && !/^\d{1,7}$/.test(text)) return null;
  const total = Number(text.replace(/[\s.,]/g, ""));
  return isPurchaseTotal(total) && total !== currentCrc ? total : null;
}

/**
 * «Corregir monto» (spec 033b US1; FR-001, FR-003, FR-014): the current amount, the new one and a
 * reason, with what will change. `onSubmit` throws when the API refuses; the step-up is the
 * caller's write wrapper.
 */
export function CorrectDialog({
  locale,
  detail,
  onSubmit,
  onCancel,
}: {
  locale: string;
  detail: AuditPurchaseDetail;
  onSubmit: (totalCrc: number, reason: string) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.audit.change");
  const titleId = useId();
  const amountId = useId();
  const reasonId = useId();
  const problemText = useAuditProblemText();
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const money = (amount: number) => formatColones(locale, amount);
  const total = parseNewTotal(typed, detail.totalCrc);
  const preview =
    total === null ? null : correctionPreview(detail.totalCrc, total, detail.commissionRates);
  const invalid = typed.trim() !== "" && total === null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (total === null || reason.trim() === "") return;
    setBusy(true);
    setMessage(null);
    try {
      await onSubmit(total, reason.trim());
    } catch (caught) {
      setMessage(problemText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal titleId={titleId} onClose={onCancel} busy={busy}>
      <h2 id={titleId} tabIndex={-1}>
        {t("title", { name: detail.business.name })}
      </h2>
      <p>{t("current", { amount: money(detail.totalCrc) })}</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label htmlFor={amountId}>{t("amount")}</label>
        <input
          id={amountId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          aria-invalid={invalid}
          aria-describedby={`${amountId}-help`}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        <p id={`${amountId}-help`} className={invalid ? "field-error" : "muted"}>
          {invalid ? t("amountInvalid") : t("amountHelp")}
        </p>
        <p className="staff-change-preview" aria-live="polite">
          {preview
            ? t("preview", {
                from: money(preview.commissionFrom),
                to: money(preview.commissionTo),
                fromPoints: preview.pointsFrom,
                toPoints: preview.pointsTo,
              })
            : null}
        </p>
        <label htmlFor={reasonId}>{t("reason")}</label>
        <textarea
          id={reasonId}
          rows={3}
          required
          maxLength={AUDIT_NOTE_MAX}
          aria-describedby={`${reasonId}-help`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <p id={`${reasonId}-help`} className="muted">
          {t("reasonHelp")}
        </p>
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button
            type="submit"
            className="button"
            disabled={busy || total === null || reason.trim() === ""}
          >
            {t("confirm")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("dismiss")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
