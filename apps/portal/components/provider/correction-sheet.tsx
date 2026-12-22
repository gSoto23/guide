"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { ProviderPurchaseView } from "@guidesk/contracts";
import { ApiError } from "@/lib/api";
import { formatTime } from "@/lib/provider/format";
import { cancelPurchase, correctPurchase, parseColones } from "@/lib/provider/purchase";
import { Modal } from "../modal";
import { InvoicePhotoInput, type InvoicePhoto } from "./invoice-photo-input";
import { useProvider } from "./provider-context";

/**
 * The correction sheet (FR-020): a new total, a new photo (or a first one, spec 039 FR-031), or the
 * cancellation, which takes the guest's points back and returns the code to «Falta registrar».
 * `onSaved` gets the purchase as the server answered it.
 */
export function CorrectionSheet({
  purchase,
  onClose,
  onSaved,
}: {
  purchase: ProviderPurchaseView;
  onClose: () => void;
  onSaved: (view: ProviderPurchaseView) => void;
}) {
  const t = useTranslations("provider.purchases");
  const form = useTranslations("provider.purchase");
  const { locale, business } = useProvider();
  const id = useId();
  const [total, setTotal] = useState(String(purchase.totalCrc));
  const [photo, setPhoto] = useState<InvoicePhoto | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function failure(error: unknown) {
    const code = error instanceof ApiError ? error.problem.code : "network";
    setMessage(code === "correction_closed" ? t("closed") : form("failed"));
    setBusy(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const totalCrc = parseColones(total);
    if (totalCrc === null) {
      setMessage(form("totalRange"));
      return;
    }
    const change = {
      ...(totalCrc === purchase.totalCrc ? {} : { totalCrc }),
      ...(photo ? { photo: photo.blob } : {}),
    };
    if (change.totalCrc === undefined && !change.photo) {
      onClose();
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      onSaved(await correctPurchase(business.businessId, purchase, change));
    } catch (error) {
      failure(error);
    }
  }

  async function cancel() {
    setBusy(true);
    setMessage(null);
    try {
      onSaved(await cancelPurchase(business.businessId, purchase.purchaseId));
    } catch (error) {
      failure(error);
    }
  }

  return (
    <Modal titleId={`${id}-title`} onClose={onClose} className="provider-sheet">
      <h2 id={`${id}-title`} tabIndex={-1}>
        {t("correctTitle")}
      </h2>
      {purchase.correctableUntil ? (
        <p className="muted">
          {form("correctUntil", {
            time: formatTime(locale, purchase.correctableUntil, business.timeZone),
          })}
        </p>
      ) : null}
      <form onSubmit={(event) => void save(event)} noValidate>
        <label htmlFor={`${id}-total`}>{form("total")}</label>
        <div className="provider-money-input">
          <span aria-hidden="true">₡</span>
          <input
            id={`${id}-total`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            value={total}
            onChange={(event) => setTotal(event.target.value)}
          />
        </div>
        <InvoicePhotoInput
          photo={photo}
          onPhoto={setPhoto}
          error={null}
          locale={locale}
          timeZone={business.timeZone}
        />
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? t("saving") : t("save")}
          </button>
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </form>
      {confirming ? (
        <div className="alert alert-warning" role="alert">
          <p>{t("cancelConfirm")}</p>
          <div className="actions">
            <button
              type="button"
              className="button button-danger"
              disabled={busy}
              onClick={() => void cancel()}
            >
              {t("cancelYes")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setConfirming(false)}
            >
              {t("close")}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="button-link provider-cancel"
          onClick={() => setConfirming(true)}
        >
          {t("cancelPurchase")}
        </button>
      )}
    </Modal>
  );
}
