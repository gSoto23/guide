"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { SupportAccessView } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { enterSignedIn } from "@/lib/full-load";
import { problemOf } from "@/lib/properties-api";
import { currentUserId, passkeyStepUp } from "@/lib/step-up";
import { Modal } from "../modal";

const SUPPORT_REASON_MIN = 3;
export const SUPPORT_REASON_MAX = 200;

/** Whether a typed reason is one the API takes (spec 046 FR-C02: 3 to 200 characters, trimmed). */
export function supportReasonValid(reason: string): boolean {
  const length = reason.trim().length;
  return length >= SUPPORT_REASON_MIN && length <= SUPPORT_REASON_MAX;
}

/**
 * Runs the passkey request with `setWaiting(true)` until it ends, however it ends (spec 047
 * FR-B01): the dialog is modal again after a failure or a cancel.
 */
export async function waitForPasskey<T>(
  setWaiting: (waiting: boolean) => void,
  request: () => Promise<T>,
): Promise<T> {
  setWaiting(true);
  try {
    return await request();
  } finally {
    setWaiting(false);
  }
}

/** Where the host portal opens after entering: the house, or the blank form for a new one. */
export function supportLanding(locale: string, propertyId: string | null): string {
  return propertyId ? `/${locale}/properties/${propertyId}` : `/${locale}/properties/new/blank`;
}

/**
 * «Entrar a {cuenta}» (spec 046 FR-C30, drawing 3): a reason, then the staff member's own passkey,
 * every time; the access lasts 60 minutes. Entering loads the host portal on the house or on the
 * blank form, with a full page load so nothing drawn for Admin stays behind.
 */
export function SupportEntryDialog({
  workspaceId,
  accountName,
  propertyId,
  locale,
  onCancel,
}: {
  workspaceId: string;
  accountName: string;
  /** The house to open, or null for «Agregar casa». */
  propertyId: string | null;
  locale: string;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.accounts.support");
  const errors = useTranslations("errors");
  const security = useTranslations("security");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  /** While the passkey request waits, the dialog isn't modal, so LastPass's picker can be used. */
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supportReasonValid(reason)) {
      setInvalid(true);
      setMessage(t("reasonRule"));
      return;
    }
    setInvalid(false);
    setBusy(true);
    setMessage(null);
    // A fresh passkey every time: the API takes one confirmation per entry (FR-C03). Spec 047
    // FR-B01: the dialog isn't modal while the passkey request waits (PR #111's fix).
    const confirmed = await waitForPasskey(setWaiting, async () =>
      passkeyStepUp(await currentUserId()),
    );
    if (!confirmed.ok) {
      setBusy(false);
      if (confirmed.reason !== "cancelled") {
        setMessage(
          security(confirmed.reason === "too_many" ? "stepUpTooManyLater" : "stepUpFailed"),
        );
      }
      return;
    }
    try {
      await apiFetch<SupportAccessView>(`/api/v1/admin/accounts/${workspaceId}/support-access`, {
        method: "POST",
        body: { reason: reason.trim() },
      });
      enterSignedIn(supportLanding(locale, propertyId));
    } catch (caught) {
      setBusy(false);
      const code = problemOf(caught)?.code ?? "internal_error";
      if (code === "rate_limited") setMessage(t("tooMany"));
      else setMessage(errors.has(code) ? errors(code) : errors("internal_error"));
    }
  }

  return (
    <Modal
      titleId="support-entry-title"
      onClose={onCancel}
      busy={busy}
      modal={!waiting}
      className="support-entry"
    >
      <h2 id="support-entry-title" tabIndex={-1}>
        {t("title", { name: accountName })}
      </h2>
      <p>{t("body")}</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label>
          {t("reason")}
          <input
            id="support-reason"
            type="text"
            maxLength={SUPPORT_REASON_MAX}
            required
            autoComplete="off"
            value={reason}
            aria-invalid={invalid}
            aria-describedby="support-reason-help"
            onChange={(event) => setReason(event.target.value)}
          />
          <span className="field-hint" id="support-reason-help">
            {t("reasonHelp")}
          </span>
        </label>
        <p className={busy ? "muted" : "visually-hidden"} role="status">
          {busy ? security("stepUpPasskeyWaiting") : null}
        </p>
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {t("enter")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
