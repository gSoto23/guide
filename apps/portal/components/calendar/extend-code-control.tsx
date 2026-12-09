"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { StayBenefitCode } from "@guidesk/contracts";
import { extensionRange, isExtensionInRange } from "@/lib/benefits";
import { useWorkspace } from "@/lib/use-workspace";

type Code = Exclude<StayBenefitCode, { missing: string }>;

/**
 * «Extender» (spec 028 US6, FR-025): owners and admins pick a new last day, from the day after
 * checkout to 30 days after it, or remove the extension. The API checks the same range.
 */
export function ExtendCodeControl({
  stayId,
  checkoutDate,
  code,
  formatDay,
  onSaved,
}: {
  stayId: string;
  checkoutDate: string;
  code: Code;
  formatDay: (date: string) => string;
  onSaved: (next: StayBenefitCode) => void;
}) {
  const t = useTranslations("benefits");
  const workspace = useWorkspace();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(code.extendedUntil ?? code.maxExtension);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const range = extensionRange(checkoutDate, code.maxExtension);
  const limits = { min: formatDay(range.min), max: formatDay(range.max) };

  async function save(extendedUntil: string | null) {
    if (!workspace) return;
    if (
      extendedUntil !== null &&
      !isExtensionInRange(extendedUntil, checkoutDate, code.maxExtension)
    ) {
      setError(t("outOfRange", limits));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const next = await workspace.api.put<StayBenefitCode>(`/stays/${stayId}/benefit-code`, {
        extendedUntil,
      });
      setOpen(false);
      if (!("missing" in next)) setStatus(t("saved", { date: formatDay(next.validUntil) }));
      onSaved(next);
    } catch {
      setError(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(day);
  }

  return (
    <div className="extend-code">
      <p role="status" className="muted">
        {status}
      </p>
      {open ? (
        <form onSubmit={submit} noValidate aria-describedby={`${id}-help`}>
          <label>
            {t("extendLabel")}
            <input
              type="date"
              value={day}
              min={range.min}
              max={range.max}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(event) => setDay(event.target.value)}
            />
          </label>
          <p id={`${id}-help`} className="muted">
            {t("extendHelp", limits)}
          </p>
          {error ? (
            <p id={`${id}-error`} className="field-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="actions">
            <button type="submit" className="button" disabled={saving}>
              {saving ? t("saving") : t("save")}
            </button>
            {code.extendedUntil ? (
              <button
                type="button"
                className="button button-secondary"
                disabled={saving}
                onClick={() => void save(null)}
              >
                {t("removeExtension")}
              </button>
            ) : null}
            <button
              type="button"
              className="button button-secondary"
              disabled={saving}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setStatus(null);
            setOpen(true);
          }}
        >
          {t("extend")}
        </button>
      )}
    </div>
  );
}
