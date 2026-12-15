"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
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

/** 029's purchase form for a validation; «Vinieron: registrar» opens it too (spec 030). */
export function purchaseHref(locale: string, code: string, validationId: string): string {
  return `/${locale}/provider/validate/${encodeURIComponent(code)}/purchase?v=${validationId}`;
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
 * The validation's answer (spec 029 P2, FR-011, FR-012): valid with its last day, place and offer,
 * or why not. Never the guest's name; there is none to show. Spec 030: the booking it is tied to,
 * and the `booking` result of «Vinieron: registrar» after the code ended (R2).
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
  const query = `?v=${view.validationId}`;
  const reason = {
    valid: null,
    booking: view.lastDay
      ? t("bookingEnded", { date: formatShortDay(locale, view.lastDay) })
      : null,
    expired: view.lastDay ? t("expired", { date: formatShortDay(locale, view.lastDay) }) : null,
    not_yet_valid: view.firstDay
      ? t("notYet", { date: formatShortDay(locale, view.firstDay) })
      : null,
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
        {actions.register ? (
          // A full page load: the purchase page's geolocation policy applies only to its own
          // document (spec 029 C18), so a client-side move would keep this page's `geolocation=()`.
          <a
            className="button button-primary"
            href={purchaseHref(locale, view.code ?? "", view.validationId)}
          >
            {t("register")}
          </a>
        ) : null}
        {actions.redeem ? (
          <Link
            className={`button ${actions.register ? "button-secondary" : "button-primary"}`}
            href={`${path}/redeem${query}`}
          >
            {t("redeem")}
          </Link>
        ) : null}
        <Link className="button button-secondary" href={`/${locale}/provider`}>
          {t("another")}
        </Link>
      </div>
      {actions.register ? <p className="muted">{t("ifNot")}</p> : null}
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
