"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { PayoutDetailsSummary } from "@guidesk/contracts";
import { parsePayoutDetails, type PayoutDetailsProblem, type PayoutMethod } from "@guidesk/domain";
import type { WorkspaceApi } from "@/lib/properties-api";
import { errorKey, useStepUp } from "@/lib/use-step-up";
import { Modal } from "../modal";

const PROBLEMS: readonly PayoutDetailsProblem[] = [
  "invalid_iban",
  "invalid_sinpe",
  "invalid_holder",
];

/**
 * «Datos de pago» (spec 031 US4, FR-025 to FR-028): the method, the number and the holder's name
 * and ID. The form never shows what was saved before, since the full number never comes back;
 * saving asks for a recent sign-in check when the API needs one. Errors show next to the field.
 */
export function PayoutDetailsForm({
  api,
  onSaved,
  onCancel,
}: {
  api: WorkspaceApi;
  onSaved: (details: PayoutDetailsSummary) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("earnings.form");
  const errors = useTranslations("errors");
  const { run, dialog } = useStepUp();
  const ids = { number: useId(), name: useId(), holderId: useId(), help: useId(), error: useId() };
  const [method, setMethod] = useState<PayoutMethod>("sinpe_movil");
  const [number, setNumber] = useState("");
  const [holderName, setHolderName] = useState("");
  const [holderId, setHolderId] = useState("");
  const [problem, setProblem] = useState<PayoutDetailsProblem | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    const parsed = parsePayoutDetails({ method, number, holderName, holderId });
    if (!parsed.ok) {
      setProblem(parsed.problem);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const saved = await run(() =>
        api.put<PayoutDetailsSummary>("/payout-details", { method, number, holderName, holderId }),
      );
      if (saved) onSaved(saved);
      else setBusy(false);
    } catch (caught) {
      setBusy(false);
      const code = errorKey(caught, PROBLEMS);
      if (code === "internal_error") setFailure(errors("internal_error"));
      else setProblem(code as PayoutDetailsProblem);
    }
  }

  const numberProblem = problem === "invalid_iban" || problem === "invalid_sinpe";
  const holderProblem = problem === "invalid_holder";
  const describe = (invalid: boolean, help?: string) =>
    [help, invalid ? ids.error : undefined].filter(Boolean).join(" ") || undefined;

  return (
    <Modal titleId="payout-details-title" onClose={onCancel}>
      <h2 id="payout-details-title" tabIndex={-1}>
        {t("title")}
      </h2>
      <p className="muted">{t("intro")}</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <fieldset>
          <legend>{t("method")}</legend>
          {(["sinpe_movil", "iban"] as const).map((option) => (
            <label key={option} className="checkbox">
              <input
                type="radio"
                name="payout-method"
                value={option}
                checked={method === option}
                onChange={() => {
                  setMethod(option);
                  setProblem(null);
                }}
              />
              {t(option)}
            </label>
          ))}
        </fieldset>
        <label htmlFor={ids.number}>{t(method === "iban" ? "ibanLabel" : "sinpeLabel")}</label>
        <input
          id={ids.number}
          inputMode={method === "iban" ? "text" : "numeric"}
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          required
          value={number}
          aria-invalid={numberProblem || undefined}
          aria-describedby={describe(numberProblem, ids.help)}
          onChange={(event) => setNumber(event.target.value)}
        />
        <span className="muted" id={ids.help}>
          {t(method === "iban" ? "ibanHelp" : "sinpeHelp")}
        </span>
        {numberProblem ? (
          <p className="field-error" id={ids.error} role="alert">
            {t(problem === "invalid_iban" ? "invalid_iban" : "invalid_sinpe")}
          </p>
        ) : null}
        <label htmlFor={ids.name}>{t("holderName")}</label>
        <input
          id={ids.name}
          autoComplete="off"
          maxLength={100}
          required
          value={holderName}
          aria-invalid={holderProblem || undefined}
          aria-describedby={describe(holderProblem)}
          onChange={(event) => setHolderName(event.target.value)}
        />
        <label htmlFor={ids.holderId}>{t("holderId")}</label>
        <input
          id={ids.holderId}
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          required
          value={holderId}
          aria-invalid={holderProblem || undefined}
          aria-describedby={describe(holderProblem)}
          onChange={(event) => setHolderId(event.target.value)}
        />
        {holderProblem ? (
          <p className="field-error" id={ids.error} role="alert">
            {t("invalid_holder")}
          </p>
        ) : null}
        {failure ? (
          <p className="alert alert-error" role="alert">
            {failure}
          </p>
        ) : null}
        <p className="muted">{t("encrypted")}</p>
        <div className="actions">
          <button type="submit" className="button" disabled={busy}>
            {t("save")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </form>
      {dialog}
    </Modal>
  );
}
