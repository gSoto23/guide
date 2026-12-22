"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { ServiceRequestReason } from "@guidesk/contracts";
import { ANSWER_REASONS } from "@/lib/extras";

export type ReasonBody = { reasonCode: ServiceRequestReason; reasonText?: string };

/** A reason from the list plus optional text for the guest (feature 008 FR-017). */
export function ReasonForm({
  action,
  busy,
  onSend,
  onBack,
}: {
  action: "decline" | "cancel";
  busy: boolean;
  onSend: (body: ReasonBody) => void;
  onBack: () => void;
}) {
  const t = useTranslations("requests");
  const id = useId();
  const [reasonCode, setReasonCode] = useState<ServiceRequestReason>("unavailable");
  const [reasonText, setReasonText] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = reasonText.trim();
    onSend({ reasonCode, ...(text ? { reasonText: text } : {}) });
  }

  return (
    <form
      className="reason-form"
      onSubmit={submit}
      aria-label={t(action === "decline" ? "decline" : "cancelConfirmed")}
    >
      <fieldset className="choices">
        <legend>{t("reasonLegend")}</legend>
        {ANSWER_REASONS.map((value) => (
          <label key={value} className="checkbox">
            <input
              type="radio"
              name={`${id}-reason`}
              checked={reasonCode === value}
              onChange={() => setReasonCode(value)}
            />
            {t(`reasons.${value}`)}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-text`}>
        {t(reasonCode === "other" ? "reasonTextRequired" : "reasonText")}
      </label>
      <textarea
        id={`${id}-text`}
        value={reasonText}
        maxLength={200}
        rows={2}
        required={reasonCode === "other"}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setReasonText(event.target.value)}
      />
      <p className="field-hint" id={`${id}-hint`}>
        {t("reasonTextHint")}
      </p>
      <div className="actions">
        {/* Spec 039: secondary, as «Nuevo extra» stays the page's one filled button. */}
        <button type="submit" className="button button-secondary" disabled={busy}>
          {t(action === "decline" ? "sendDecline" : "sendCancel")}
        </button>
        <button type="button" className="button button-quiet" onClick={onBack}>
          {t("back")}
        </button>
      </div>
    </form>
  );
}
