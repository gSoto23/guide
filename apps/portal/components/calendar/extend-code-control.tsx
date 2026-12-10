"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { StayBenefitCode } from "@guidesk/contracts";
import { focusSoon } from "@/lib/admin/focus";
import { extensionRange, isExtensionInRange } from "@/lib/benefits";
import { useWorkspace } from "@/lib/use-workspace";

type Code = Exclude<StayBenefitCode, { missing: string }>;

/**
 * «Extender» (spec 028 US6, FR-025): owners and admins pick a new last day, from the day after
 * checkout to 30 days after it, or remove the extension. The API checks the same range. Opening
 * moves focus to the date, and saving or cancelling brings it back to «Extender» (WCAG 2.4.3).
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

  function close() {
    setOpen(false);
    setError(null);
    focusSoon(`${id}-extend`);
  }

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
      close();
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
        <form onSubmit={submit} noValidate>
          <label>
            {t("extendLabel")}
            <input
              type="date"
              value={day}
              min={range.min}
              max={range.max}
              required
              data-focus={`${id}-date`}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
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
              onClick={close}
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="button button-secondary"
          data-focus={`${id}-extend`}
          onClick={() => {
            setStatus(null);
            setOpen(true);
            focusSoon(`${id}-date`);
          }}
        >
          {t("extend")}
        </button>
      )}
    </div>
  );
}
