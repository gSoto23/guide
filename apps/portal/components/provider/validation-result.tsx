"use client";

import Link from "next/link";
import { useEffect, useRef, type Ref } from "react";
import { useTranslations } from "next-intl";
import type { ProviderValidationView } from "@guidesk/contracts";
import { isRegistrableResult, todayIn } from "@guidesk/domain";
import { check, clock, close, Icon } from "@guidesk/ui";
import type { Problem } from "@/lib/api";
import { formatClock, formatPercent, formatShortDay, formatTime } from "@/lib/provider/format";

/** Answers a retry cannot change. */
const FINAL = new Set([
  "rate_limited",
  "access_locked",
  "business_paused",
  "business_out",
  "not_found",
]);

interface ResultProps {
  view: ProviderValidationView;
  locale: string;
  /** The business's zone, for «hoy» on a booking. */
  timeZone: string;
  /** Out of the network: no registering or redeeming (FR-008). */
  out: boolean;
  now?: number;
}

/**
 * «Código válido» and the code (spec 039 mockups), or «Válido por la reserva» with the booking it
 * is tied to. It takes focus when it replaces «Validando…», so a screen reader reads it.
 */
export function ValidBanner({
  view,
  locale,
  timeZone,
  bannerRef,
  now,
}: {
  view: ProviderValidationView;
  locale: string;
  timeZone: string;
  bannerRef?: Ref<HTMLDivElement>;
  now?: number;
}) {
  const t = useTranslations("provider.result");
  return (
    <div className="provider-valid" ref={bannerRef} tabIndex={-1}>
      <span className="provider-valid-icon" aria-hidden="true">
        <Icon data={check} size={20} />
      </span>
      <span className="provider-valid-text">
        <strong>{view.result === "valid" ? t("valid") : t("booking")}</strong>
        <span className="provider-code-text">{view.code}</span>
        {view.validUntil ? (
          <span>
            {view.place
              ? t("validWhere", {
                  date: formatShortDay(locale, view.validUntil),
                  place: view.place.zoneName ?? view.place.country,
                })
              : t("validOn", { date: formatShortDay(locale, view.validUntil) })}
          </span>
        ) : null}
        {view.result === "booking" && view.lastDay ? (
          <span>{t("bookingEnded", { date: formatShortDay(locale, view.lastDay) })}</span>
        ) : null}
        {view.booking ? (
          <span>
            {bookingHere(t, locale, view.booking, todayIn(timeZone, new Date(now ?? Date.now())))}
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** «Descuento 10 %» and, at a shop, «Puntos del huésped 84» (spec 039 mockups). */
export function CodeStats({ view, locale }: { view: ProviderValidationView; locale: string }) {
  const t = useTranslations("provider.result");
  return (
    <dl className="card provider-code-stats">
      <div>
        <dt>{t("discount")}</dt>
        <dd>{view.offer ? formatPercent(locale, view.offer.guestDiscountBp) : "—"}</dd>
      </div>
      {view.result === "valid" && view.balance !== null ? (
        <div>
          <dt>{t("guestPoints")}</dt>
          <dd>{view.balance}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/**
 * What a result lets the cashier do next: a `booking` result registers like a valid one (R2), and
 * only a valid one redeems.
 */
export function resultActions(view: ProviderValidationView, out: boolean, now = Date.now()) {
  const registrable = isRegistrableResult(view.result);
  const windowOpen =
    registrable && view.registrableUntil !== null && Date.parse(view.registrableUntil) > now;
  return {
    windowClosed: registrable && !windowOpen,
    register: windowOpen && !out && view.offer !== null && view.purchase === null,
    redeem:
      view.result === "valid" &&
      windowOpen &&
      !out &&
      view.balance !== null &&
      view.redemption === null,
  };
}

/**
 * The validation's answer when it takes no purchase (spec 029 P2, FR-011, FR-012): why not, or a
 * valid code whose purchase is registered, whose 24 hours passed, or at a shop that only redeems.
 * Never the guest's name; there is none to show. Spec 030: the booking it is tied to. A validation
 * that takes a purchase shows the purchase form instead (spec 039, `PurchaseForm`).
 */
export function ValidationResult({ view, locale, timeZone, out, now }: ResultProps) {
  const t = useTranslations("provider.result");
  const provider = useTranslations("provider");
  const valid = view.result === "valid";
  const registrable = isRegistrableResult(view.result);
  const actions = resultActions(view, out, now);
  const heading = useRef<HTMLHeadingElement>(null);
  // The answer replaces «Validando…»: focus moves to it so a screen reader reads it.
  useEffect(() => heading.current?.focus(), [view.validationId]);
  const path = `/${locale}/provider/validate/${encodeURIComponent(view.code ?? "")}`;
  const reason = {
    valid: null,
    booking: view.lastDay
      ? t("bookingEnded", { date: formatShortDay(locale, view.lastDay) })
      : null,
    expired: view.lastDay ? t("expired", { date: formatShortDay(locale, view.lastDay) }) : null,
    // Only a validation recorded before 2026-12-27 can say this: codes now work from their creation.
    not_yet_valid: null,
    other_country: t("otherCountry"),
    revoked: t("revoked"),
    unknown: t("unknown"),
  }[view.result];

  // UI plan §5.3: a code that isn't valid yet waits; the other refusals are danger.
  const waiting = view.result === "not_yet_valid";
  const tone = registrable ? "is-valid" : waiting ? "is-waiting" : "is-invalid";

  return (
    <div className="provider-column">
      <section className={`card provider-result ${tone}`} aria-labelledby="provider-result-title">
        <span className="provider-result-icon" aria-hidden="true">
          <Icon data={registrable ? check : waiting ? clock : close} />
        </span>
        <h1 id="provider-result-title" ref={heading} tabIndex={-1}>
          {valid ? t("valid") : registrable ? t("booking") : t("invalid")}
        </h1>
        {registrable ? null : (
          <span className={`badge ${waiting ? "badge-waiting" : "badge-danger"}`}>
            {t(`state.${view.result}`)}
          </span>
        )}
        {view.code ? <p className="provider-result-code">{view.code}</p> : null}
        {reason ? <p>{reason}</p> : null}
        {view.booking ? (
          <p className="provider-result-booking">
            {bookingHere(t, locale, view.booking, todayIn(timeZone, new Date(now ?? Date.now())))}
          </p>
        ) : null}
        {registrable ? (
          <dl className="provider-facts">
            {view.validUntil ? (
              <div>
                <dt>{t("validUntil")}</dt>
                <dd>{formatShortDay(locale, view.validUntil)}</dd>
              </div>
            ) : null}
            {view.place ? (
              <div>
                <dt>{t("house")}</dt>
                <dd>{view.place.zoneName ?? view.place.country}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {registrable ? <p className="muted">{t("noName")}</p> : null}
        {registrable && view.offer ? (
          <p className="provider-result-offer">
            {t("applyOffer", { percent: formatPercent(locale, view.offer.guestDiscountBp) })}
          </p>
        ) : null}
        {valid && view.balance !== null ? (
          <p className="provider-result-offer">
            {t("balance", { points: provider("points", { count: view.balance }) })}
          </p>
        ) : null}
        {registrable && view.offer === null && view.balance === null ? <p>{t("noOffer")}</p> : null}
      </section>

      {view.purchase ? <p className="alert alert-success">{t("registered")}</p> : null}
      {view.redemption ? <p className="alert alert-success">{t("redeemed")}</p> : null}
      {actions.windowClosed && !view.purchase && !view.redemption ? (
        <p className="alert alert-warning">{t("windowClosed")}</p>
      ) : null}

      <div className="provider-actions">
        {actions.redeem ? (
          <Link className="button button-primary" href={`${path}/redeem?v=${view.validationId}`}>
            {t("redeem")}
          </Link>
        ) : null}
        <Link className="button button-secondary" href={`/${locale}/provider`}>
          {t("another")}
        </Link>
      </div>
    </div>
  );
}

/** «Reserva aquí: hoy 7:00 p. m.», or its day when the booking was another day (spec 030). */
function bookingHere(
  t: (key: string, values?: Record<string, string>) => string,
  locale: string,
  booking: NonNullable<ProviderValidationView["booking"]>,
  today: string,
): string {
  const time = booking.time ? formatClock(locale, booking.time) : null;
  if (booking.date === today) {
    return t("bookingHere", { when: time ? t("bookingTodayAt", { time }) : t("bookingToday") });
  }
  const day = formatShortDay(locale, booking.date);
  return t("bookingHere", { when: time ? `${day} · ${time}` : day });
}

/** The answer when there is none: no signal, a limit, a lock or a pause (FR-012, FR-014). */
export function ValidationProblem({
  problem,
  locale,
  timeZone,
  onRetry,
}: {
  problem: Problem;
  locale: string;
  timeZone: string;
  onRetry: () => void;
}) {
  const t = useTranslations("provider.result");
  const gate = useTranslations("provider.gate");
  const until = typeof problem.until === "string" ? problem.until : null;
  const time = until ? formatTime(locale, until, timeZone) : "";
  const message =
    {
      network: t("networkError"),
      rate_limited: t("rateLimited"),
      access_locked: t("accessLocked", { time }),
      business_paused: until ? t("businessPaused", { time }) : t("businessPausedStaff"),
      business_out: t("businessOut"),
      not_found: t("notFound"),
    }[problem.code] ?? gate("error");
  const retry = !FINAL.has(problem.code);

  return (
    <div className="provider-column">
      <section className="card provider-result is-invalid" aria-labelledby="provider-result-title">
        <span className="provider-result-icon" aria-hidden="true">
          <Icon data={close} />
        </span>
        <h1 id="provider-result-title">{t("invalid")}</h1>
        <p role="alert">{message}</p>
      </section>
      <div className="provider-actions">
        {retry ? (
          <button type="button" className="button button-primary" onClick={onRetry}>
            {gate("retry")}
          </button>
        ) : null}
        <Link className="button button-secondary" href={`/${locale}/provider`}>
          {t("another")}
        </Link>
      </div>
    </div>
  );
}
