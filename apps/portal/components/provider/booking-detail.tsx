"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type Ref } from "react";
import { useTranslations } from "next-intl";
import type { ProviderBookingView, ProviderBookingVisit } from "@guidesk/contracts";
import { todayIn } from "@guidesk/domain";
import { chevronLeft, Icon } from "@guidesk/ui";
import { ApiError, apiFetch } from "@/lib/api";
import { bookingPath } from "@/lib/provider/api";
import { formatLongDay, formatShortDay, formatTime } from "@/lib/provider/format";
import { purchaseHref } from "@/lib/provider/purchase";
import { bookingRefusal, bookingStatusClass, bookingStatusText, bookingWhen } from "./booking-text";
import { ProposeSheet } from "./propose-sheet";
import { useProvider } from "./provider-context";
import { useConfirm } from "@/components/confirm-dialog";

type State =
  | { kind: "loading" }
  | { kind: "error"; error: unknown }
  | { kind: "ready"; view: ProviderBookingView };

/**
 * A booking in the panel (spec 030 P6, FR-012 to FR-015): the date, time, people, note, the code
 * and until when it is valid, and never the guest's name, stay or guide. «Confirmar» is the main
 * action, «Proponer otra hora» opens the sheet and «No hay espacio» is the quiet danger. After a
 * confirmed booking's time (US4), «Vinieron: registrar» opens 029's purchase form and «No
 * llegaron» asks first. When another access answered first, the page says so and shows how the
 * booking stands.
 */
export function BookingDetail({
  bookingId,
  onAnswered,
}: {
  bookingId: string;
  /** The lists and the tab's count read again after an answer. */
  onAnswered: () => void;
}) {
  const t = useTranslations("provider.bookings");
  const ask = useConfirm();
  const { locale, business, refresh } = useProvider();
  const titleId = useId();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "refused"; text: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    try {
      const view = await apiFetch<ProviderBookingView>(bookingPath(business.businessId, bookingId));
      setState({ kind: "ready", view });
    } catch (error) {
      setState({ kind: "error", error });
    }
  }, [bookingId, business.businessId]);

  useEffect(() => {
    setNotice(null);
    setState({ kind: "loading" });
    void load();
  }, [load]);

  function answered(view: ProviderBookingView) {
    setState({ kind: "ready", view });
    setNotice({ tone: "done", text: t("answered") });
    onAnswered();
    void refresh();
  }

  async function refused(error: unknown) {
    setNotice({ tone: "refused", text: bookingRefusal(t, locale, error) });
    // Another access answered, or the time passed: show how the booking stands now.
    if (error instanceof ApiError && error.problem.status === 409) {
      await load();
      onAnswered();
    }
  }

  async function answer(action: "confirm" | "decline" | "no-show") {
    if (busy) return;
    if (
      action === "no-show" &&
      !(await ask({ title: t("noShowConfirm"), action: t("actions.noShow") }))
    ) {
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      answered(
        await apiFetch<ProviderBookingView>(bookingPath(business.businessId, bookingId, action), {
          method: "POST",
        }),
      );
    } catch (error) {
      await refused(error);
    } finally {
      setBusy(false);
    }
  }

  /** «Vinieron: registrar»: the validation, then the purchase form (FR-021). */
  async function visit() {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const { validationId, code } = await apiFetch<ProviderBookingVisit>(
        bookingPath(business.businessId, bookingId, "visit"),
        { method: "POST" },
      );
      // A full page load: the purchase page's geolocation policy applies only to its own document
      // (spec 029 C18), as from the validation result.
      window.location.assign(purchaseHref(locale, code, validationId));
    } catch (error) {
      await refused(error);
      setBusy(false);
    }
  }

  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {t("title")}…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="card" role="alert">
        <p>{bookingRefusal(t, locale, state.error)}</p>
      </div>
    );
  }

  const { view } = state;
  const pending = view.status === "pending";
  return (
    <article className="card booking-detail" aria-labelledby={titleId}>
      <Link className="booking-back" href={`/${locale}/provider/bookings`}>
        <Icon data={chevronLeft} size={18} />
        {t("title")}
      </Link>
      <BookingFacts
        view={view}
        locale={locale}
        timeZone={business.timeZone}
        titleId={titleId}
        headingRef={heading}
      />
      {notice ? (
        <p
          className={notice.tone === "done" ? "alert alert-success" : "alert alert-error"}
          role={notice.tone === "done" ? "status" : "alert"}
        >
          {notice.text}
        </p>
      ) : null}
      {view.actions.length > 0 ? (
        <div className="actions booking-actions">
          {view.actions.includes("confirm") ? (
            <button
              type="button"
              className="button button-primary"
              disabled={busy}
              onClick={() => void answer("confirm")}
            >
              {t("actions.confirm")}
            </button>
          ) : null}
          {view.actions.includes("propose") ? (
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => setProposing(true)}
            >
              {t("actions.propose")}
            </button>
          ) : null}
          {view.actions.includes("decline") ? (
            <button
              type="button"
              className="button button-danger-quiet"
              disabled={busy}
              onClick={() => void answer("decline")}
            >
              {t("actions.decline")}
            </button>
          ) : null}
          {view.actions.includes("visit") ? (
            <button
              type="button"
              className="button button-primary"
              disabled={busy}
              onClick={() => void visit()}
            >
              {t("actions.visit")}
            </button>
          ) : null}
          {view.actions.includes("no_show") ? (
            <button
              type="button"
              className="button button-danger-quiet"
              disabled={busy}
              onClick={() => void answer("no-show")}
            >
              {t("actions.noShow")}
            </button>
          ) : null}
        </div>
      ) : null}
      {pending ? <p className="muted">{t("unansweredHint")}</p> : null}
      {proposing ? (
        <ProposeSheet
          booking={view}
          onClose={() => setProposing(false)}
          onProposed={(proposed) => {
            setProposing(false);
            answered(proposed);
            heading.current?.focus();
          }}
        />
      ) : null}
    </article>
  );
}

/**
 * What the business learns of a booking (FR-012): when it arrived, the date, time and people, the
 * status once answered, the note, the code and its last day, and «Sin el nombre del huésped».
 */
export function BookingFacts({
  view,
  locale,
  timeZone,
  titleId,
  headingRef,
  now = new Date(),
}: {
  view: ProviderBookingView;
  locale: string;
  timeZone: string;
  titleId: string;
  headingRef?: Ref<HTMLHeadingElement>;
  now?: Date;
}) {
  const t = useTranslations("provider.bookings");
  const arrivedTime = formatTime(locale, view.arrivedAt, timeZone);
  const arrivedDay = todayIn(timeZone, new Date(view.arrivedAt));
  const pending = view.status === "pending";
  return (
    <>
      <p className="muted">
        {pending && arrivedDay === todayIn(timeZone, now)
          ? t("arrived", { time: arrivedTime })
          : t("arrivedOn", { date: formatShortDay(locale, arrivedDay), time: arrivedTime })}
      </p>
      <h1 id={titleId} ref={headingRef} tabIndex={-1}>
        {bookingWhen(locale, view.date, view.time)}
      </h1>
      {view.party !== null ? (
        <p className="booking-party">{t("party", { count: view.party })}</p>
      ) : null}
      {pending ? null : (
        <p className={bookingStatusClass(view)}>{bookingStatusText(t, locale, view)}</p>
      )}
      <dl className="booking-facts">
        {view.note ? (
          <div>
            <dt>{t("note")}</dt>
            <dd className="booking-note">{view.note}</dd>
          </div>
        ) : null}
        <div>
          <dt>{t("code")}</dt>
          <dd>
            <span className="provider-result-code">{view.code}</span>{" "}
            <span className="muted">
              {t("validUntil", { date: formatLongDay(locale, view.codeValidUntil) })}
            </span>
          </dd>
        </div>
      </dl>
      <p className="muted booking-no-name">{t("noName")}</p>
    </>
  );
}
