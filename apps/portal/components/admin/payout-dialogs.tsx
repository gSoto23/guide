"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AdminPayoutBatch } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { costaRicaToday } from "@/lib/money";
import { problemOf } from "@/lib/properties-api";
import { formatColones } from "@/lib/provider/format";
import { Modal } from "../modal";
import { useAdminWrite } from "./admin-actions";

/** The A6 refusals with their own text (contracts/money-api.md). */
export const PAYOUT_PROBLEMS = [
  "details_not_needed",
  "details_requested_recently",
  "no_ready_payouts",
  "batch_not_pending",
  "invalid_payout_selection",
  "invalid_paid_on",
] as const;

/**
 * «Marcar como pagados» (spec 031 FR-036): staff confirm each host and amount that left the bank
 * and the day; unchecked payouts are released to the next payout. The API asks for the passkey
 * when the last confirmation is older than 10 minutes, and the shared dialog retries.
 */
export function MarkPayoutsPaidDialog({
  batch,
  locale,
  onDone,
  onCancel,
}: {
  batch: AdminPayoutBatch;
  locale: string;
  onDone: (closed: AdminPayoutBatch) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.payouts");
  const errors = useTranslations("errors");
  const write = useAdminWrite();
  const [paidOn, setPaidOn] = useState(costaRicaToday());
  // A payout left out of the bank list starts unchecked: staff mark it only if an earlier list
  // paid it (review S2).
  const [checked, setChecked] = useState(
    () =>
      new Set(batch.payouts.filter((payout) => !payout.detailsChanged).map((payout) => payout.id)),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const total = batch.payouts
    .filter((payout) => checked.has(payout.id))
    .reduce((sum, payout) => sum + payout.amountCrc, 0);

  function toggle(id: string) {
    setChecked((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const closed = await write(() =>
        apiFetch<AdminPayoutBatch>(`/api/v1/admin/payouts/batches/${batch.id}/paid`, {
          method: "POST",
          body: { paidOn, payoutIds: [...checked] },
        }),
      );
      if (closed) onDone(closed);
      else setBusy(false);
    } catch (caught) {
      setBusy(false);
      const code = problemOf(caught)?.code ?? "internal_error";
      setMessage(
        (PAYOUT_PROBLEMS as readonly string[]).includes(code)
          ? t(`problems.${code as (typeof PAYOUT_PROBLEMS)[number]}`)
          : errors.has(code)
            ? errors(code)
            : errors("internal_error"),
      );
    }
  }

  return (
    <Modal titleId="payouts-paid-title" onClose={onCancel}>
      <h2 id="payouts-paid-title" tabIndex={-1}>
        {t("paidDialog.title")}
      </h2>
      <p>{t("paidDialog.body")}</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <fieldset>
          <legend>{t("paidDialog.hosts")}</legend>
          {batch.payouts.map((payout) => (
            <label key={payout.id} className="checkbox">
              <input
                type="checkbox"
                checked={checked.has(payout.id)}
                onChange={() => toggle(payout.id)}
              />
              {payout.name || t("pending.deletedHost")} · {payout.hint} ·{" "}
              {formatColones(locale, payout.amountCrc)}
              {payout.detailsChanged ? (
                <span className="muted"> · {t("paidDialog.detailsChanged")}</span>
              ) : null}
            </label>
          ))}
        </fieldset>
        <label>
          {t("paidDialog.date")}
          <input
            type="date"
            required
            max={costaRicaToday()}
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
          />
        </label>
        <p aria-live="polite">{t("paidDialog.total", { amount: formatColones(locale, total) })}</p>
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button" disabled={busy || paidOn === ""}>
            {t("paidDialog.confirm")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("paidDialog.cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
