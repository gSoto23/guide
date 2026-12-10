"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { ProviderBookingView } from "@guidesk/contracts";
import { todayIn } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { bookingPath } from "@/lib/provider/api";
import { formatLongDay } from "@/lib/provider/format";
import { Modal } from "../modal";
import { bookingRefusal } from "./booking-text";
import { useProvider } from "./provider-context";

/**
 * «Proponer otra hora» (spec 030 FR-013, P6 `ProposeTimeSheet`): a date while the guest's code is
 * valid and, when the business asks it, a time in 15-minute steps. The API checks the business's
 * hours and the code the same way as the guest's request and says why when it refuses.
 */
export function ProposeSheet({
  booking,
  onClose,
  onProposed,
}: {
  booking: ProviderBookingView;
  onClose: () => void;
  onProposed: (view: ProviderBookingView) => void;
}) {
  const t = useTranslations("provider.bookings");
  const { locale, business } = useProvider();
  const titleId = useId();
  const errorId = useId();
  const [date, setDate] = useState(booking.date);
  const [time, setTime] = useState(booking.time ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = todayIn(business.timeZone);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const view = await apiFetch<ProviderBookingView>(
        bookingPath(business.businessId, booking.id, "propose"),
        { method: "POST", body: booking.asks.time ? { date, time } : { date } },
      );
      onProposed(view);
    } catch (refused) {
      setError(bookingRefusal(t, locale, refused));
      setBusy(false);
    }
  }

  return (
    <Modal titleId={titleId} onClose={onClose} className="provider-sheet">
      <h2 id={titleId} tabIndex={-1}>
        {t("proposeSheet.title")}
      </h2>
      <form onSubmit={(event) => void submit(event)} aria-describedby={error ? errorId : undefined}>
        <div className="field">
          <label htmlFor={`${titleId}-date`}>{t("proposeSheet.date")}</label>
          <input
            id={`${titleId}-date`}
            type="date"
            required
            min={today}
            max={booking.codeValidUntil}
            aria-describedby={`${titleId}-date-hint`}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <p id={`${titleId}-date-hint`} className="field-hint">
            {t("validUntil", { date: formatLongDay(locale, booking.codeValidUntil) })}
          </p>
        </div>
        {booking.asks.time ? (
          <div className="field">
            <label htmlFor={`${titleId}-time`}>{t("proposeSheet.time")}</label>
            <input
              id={`${titleId}-time`}
              type="time"
              required
              step={900}
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </div>
        ) : null}
        {error ? (
          <p id={errorId} className="alert alert-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {t("proposeSheet.send")}
          </button>
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t("proposeSheet.cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
