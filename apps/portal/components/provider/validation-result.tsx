"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { ProviderValidationView } from "@guidesk/contracts";
import { check, close, Icon } from "@guidesk/ui";
import type { Problem } from "@/lib/api";
import { formatPercent, formatShortDay, formatTime } from "@/lib/provider/format";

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
  /** Out of the network: no registering or redeeming (FR-008). */
  out: boolean;
  now?: number;
}

/** What a result lets the cashier do next. */
export function resultActions(view: ProviderValidationView, out: boolean, now = Date.now()) {
  const valid = view.result === "valid";
  const windowOpen =
    valid && view.registrableUntil !== null && Date.parse(view.registrableUntil) > now;
  return {
    windowClosed: valid && !windowOpen,
    register: windowOpen && !out && view.offer !== null && view.purchase === null,
    redeem: windowOpen && !out && view.balance !== null && view.redemption === null,
  };
}

/**
 * The validation's answer (spec 029 P2, FR-011, FR-012): valid with its last day, place and offer,
 * or why not. Never the guest's name; there is none to show.
 */
export function ValidationResult({ view, locale, out, now }: ResultProps) {
  const t = useTranslations("provider.result");
  const provider = useTranslations("provider");
  const valid = view.result === "valid";
  const actions = resultActions(view, out, now);
  const heading = useRef<HTMLHeadingElement>(null);
  // The answer replaces «Validando…»: focus moves to it so a screen reader reads it.
  useEffect(() => heading.current?.focus(), [view.validationId]);
  const path = `/${locale}/provider/validate/${encodeURIComponent(view.code ?? "")}`;
  const query = `?v=${view.validationId}`;
  const reason = {
    valid: null,
    expired: view.lastDay ? t("expired", { date: formatShortDay(locale, view.lastDay) }) : null,
    not_yet_valid: view.firstDay
      ? t("notYet", { date: formatShortDay(locale, view.firstDay) })
      : null,
    other_country: t("otherCountry"),
    revoked: t("revoked"),
    unknown: t("unknown"),
  }[view.result];

  return (
    <div className="provider-column">
      <section
        className={`card provider-result ${valid ? "is-valid" : "is-invalid"}`}
        aria-labelledby="provider-result-title"
      >
        <span className="provider-result-icon" aria-hidden="true">
          <Icon data={valid ? check : close} />
        </span>
        <h1 id="provider-result-title" ref={heading} tabIndex={-1}>
          {valid ? t("valid") : t("invalid")}
        </h1>
        {view.code ? <p className="provider-result-code">{view.code}</p> : null}
        {reason ? <p>{reason}</p> : null}
        {valid ? (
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
        {valid ? <p className="muted">{t("noName")}</p> : null}
        {valid && view.offer ? (
          <p className="provider-result-offer">
            {t("applyOffer", { percent: formatPercent(locale, view.offer.guestDiscountBp) })}
          </p>
        ) : null}
        {valid && view.balance !== null ? (
          <p className="provider-result-offer">
            {t("balance", { points: provider("points", { count: view.balance }) })}
          </p>
        ) : null}
        {valid && view.offer === null && view.balance === null ? <p>{t("noOffer")}</p> : null}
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
          <a className="button button-primary" href={`${path}/purchase${query}`}>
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
