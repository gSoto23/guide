"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { BusinessDetail } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import type { BusinessStatus } from "@/lib/admin/businesses";
import { problemOf } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";

const REASON_MAX = 300;

/**
 * Confirms a status change (spec 027 FR-016, FR-019): «Mandar aviso» and «Sacar de la red» need
 * a reason, which stays in the history; «Sacar de la red» also asks for the passkey when the last
 * confirmation is older than 10 minutes.
 */
export function StatusDialog({
  detail,
  to,
  onDone,
  onCancel,
  onConflict,
}: {
  detail: BusinessDetail;
  to: BusinessStatus;
  onDone: (next: BusinessDetail) => void;
  onCancel: () => void;
  onConflict: () => void;
}) {
  const t = useTranslations("admin.businesses.status");
  const errors = useTranslations("errors");
  const { run, dialog } = useStepUp();
  const heading = useRef<HTMLHeadingElement>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const needsReason = to !== "active";

  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (needsReason && reason.trim() === "") {
      setMessage(t("reasonRequired"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const next = await run(() =>
        apiFetch<BusinessDetail>(`/api/v1/admin/businesses/${detail.id}/status`, {
          method: "POST",
          body: {
            to,
            ...(needsReason ? { reason: reason.trim() } : {}),
            revision: detail.revision,
          },
        }),
      );
      if (next) onDone(next);
      else setBusy(false);
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "internal_error";
      setBusy(false);
      if (code === "version_conflict" || code === "invalid_transition") {
        onConflict();
        return;
      }
      setMessage(errors.has(code) ? errors(code) : errors("internal_error"));
    }
  }

  return (
    <div
      className={`card status-dialog${to === "out" ? " danger-zone" : ""}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="status-dialog-title"
    >
      <h2 id="status-dialog-title" ref={heading} tabIndex={-1}>
        {t(`${to}.title`, { name: detail.name })}
      </h2>
      <p>{t(`${to}.body`)}</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        {needsReason ? (
          <label>
            {t("reason")}
            <textarea
              id="status-reason"
              rows={3}
              maxLength={REASON_MAX}
              required
              value={reason}
              aria-invalid={Boolean(message && reason.trim() === "")}
              aria-describedby="status-reason-help"
              onChange={(event) => setReason(event.target.value)}
            />
            <span className="muted" id="status-reason-help">
              {t("reasonHelp")}
            </span>
          </label>
        ) : null}
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button
            type="submit"
            className={to === "out" ? "button button-danger" : "button"}
            disabled={busy}
          >
            {t(`${to}.confirm`)}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </form>
      {dialog}
    </div>
  );
}
