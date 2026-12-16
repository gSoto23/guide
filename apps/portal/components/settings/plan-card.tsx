"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { costaRicaToday } from "@/lib/money";
import {
  askMoreHref,
  chargingLine,
  formatDay,
  formatMoment,
  formatRenewal,
  share,
} from "@/lib/plan";
import { formatLongDay, formatMonth, formatUsd } from "@/lib/provider/format";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { HousePlanSelect } from "../plan/house-plan-select";
import { PaymentCard } from "./payment-card";

/**
 * «Plan» in Ajustes (spec 034a FR-011; spec 032c US2; feature 019 US4): what is unpaid, «Plan por
 * propiedad» with each active house's plan and monthly price, the total, when Guidesk charges and
 * the month's estimate, the card (spec 034b), «Respuestas de IA: X de Y este mes» with its bar,
 * «Free: X de 2», the top-ups with their expiry and how to ask for more, and «Detalles del plan».
 * The owner changes plans and the card; admins read them; the API refuses invitados too.
 */
export function PlanCard({ locale, workspace }: { locale: string; workspace: CurrentWorkspace }) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors");
  const id = useId();
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<PlanSummary>("/plan", controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, version]);

  let body;
  if (failed) {
    body = (
      <p className="alert alert-error" role="alert">
        {errors("internal_error")}
      </p>
    );
  } else if (!summary) {
    body = <p className="muted">{t("loading")}</p>;
  } else {
    const { aiReplies, billing, free, topUps } = summary;
    const charging = chargingLine(locale, billing.firstMonth, costaRicaToday());
    // Replies above the month's allowance came from top-ups (or were already in flight).
    const fromTopUps = Math.max(0, aiReplies.used - aiReplies.limit);
    const replyNotes = [
      aiReplies.source === "payment_failed"
        ? t("repliesUnpaid")
        : aiReplies.source === "custom"
          ? t("custom")
          : t("repliesRule"),
      ...(fromTopUps > 0 ? [t("fromTopUps", { count: fromTopUps })] : []),
      t("resets", { date: formatRenewal(locale, aiReplies.resetsAt) }),
    ];
    body = (
      <>
        {billing.open.map((charge) => (
          <p
            key={charge.month}
            className={`alert ${charge.reason ? "alert-error" : "alert-info"}`}
            data-charge={charge.month}
          >
            <strong>
              {t("unpaid.month", {
                month: formatMonth(locale, charge.month),
                amount: formatUsd(locale, charge.totalCents),
              })}
            </strong>{" "}
            {charge.reason === null
              ? t("unpaid.waiting")
              : `${t(`unpaid.${charge.reason}`)} ${
                  charge.nextAttemptOn
                    ? t("unpaid.next", { date: formatLongDay(locale, charge.nextAttemptOn) })
                    : t("unpaid.last")
                }`}
          </p>
        ))}
        <h2 id={`${id}-houses`}>{t("perHouseTitle")}</h2>
        {summary.properties.length === 0 ? (
          <p className="muted">{t("noHouses")}</p>
        ) : (
          <>
            {billing.canManage ? (
              <p className="muted" id={`${id}-asks`}>
                {t("house.asksFirst")}
              </p>
            ) : null}
            <ul className="list-plain bar-list" aria-labelledby={`${id}-houses`}>
              {summary.properties.map((house) => (
                <li key={house.id} className="bar-row house-plan-row">
                  <span>{house.name}</span>
                  <span className="bar-value house-plan">
                    {billing.canManage ? (
                      <HousePlanSelect
                        api={workspace.api}
                        locale={locale}
                        house={house}
                        summary={summary}
                        hintId={`${id}-asks`}
                        onSaved={setSummary}
                      />
                    ) : (
                      <span className="badge badge-neutral">{t(`names.${house.plan}`)}</span>
                    )}{" "}
                    {t("price", { amount: formatUsd(locale, house.priceCents) })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p>
          <strong>{t("total", { amount: formatUsd(locale, summary.totalCents) })}</strong>
        </p>
        <p className="muted">
          {charging.key === "chargesFrom"
            ? t("chargesFrom", { date: charging.date })
            : t(charging.key)}
        </p>
        <p className="muted">
          {t("estimate", {
            month: formatMonth(locale, billing.estimate.month),
            amount: formatUsd(locale, billing.estimate.totalCents),
          })}
        </p>
        {summary.prices.volume ? <p className="muted">{t("volume")}</p> : null}
        <PaymentCard
          api={workspace.api}
          locale={locale}
          billing={billing}
          onChanged={() => setVersion((current) => current + 1)}
        />
        <h2>{t("limitsTitle")}</h2>
        <ul className="list-plain bar-list">
          <li className="bar-row">
            <span>{t("replies")}</span>
            <span className="bar-value">
              {t("aiUsage", {
                used: Math.min(aiReplies.used, aiReplies.limit),
                limit: aiReplies.limit,
              })}
            </span>
            <span className="bar-track" aria-hidden="true">
              <span
                className="bar-fill"
                style={{ width: `${share(aiReplies.used, aiReplies.limit)}%` }}
              />
            </span>
            {replyNotes.map((note) => (
              <span key={note} className="bar-note muted">
                {note}
              </span>
            ))}
          </li>
          <li className="bar-row">
            <span className="bar-value">{t("free", { used: free.used, limit: free.limit })}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ width: `${share(free.used, free.limit)}%` }} />
            </span>
            <span className="bar-note muted">{t("freeHint")}</span>
            <span className="bar-note muted">
              {billing.canManage && billing.card
                ? t("extraChoose")
                : summary.extraPropertyPlan
                  ? t("extra", { plan: t(`names.${summary.extraPropertyPlan}`) })
                  : t("extraNone")}
            </span>
          </li>
        </ul>
        {summary.changedAt ? (
          <p className="muted">{t("changed", { date: formatMoment(locale, summary.changedAt) })}</p>
        ) : null}

        <h2>{t("topUpsTitle")}</h2>
        <p className="muted">{t("topUpsIntro")}</p>
        {topUps.balance > 0 ? (
          <>
            <p>{t("topUpsBalance", { balance: topUps.balance })}</p>
            <ul className="list-plain bar-list">
              {topUps.items.map((item) => (
                <li key={item.id} className="bar-row">
                  <span className="bar-value">
                    {t("topUpItem", {
                      remaining: item.remaining,
                      granted: item.granted,
                      date: formatDay(locale, item.expiresAt),
                    })}
                  </span>
                  <span className="bar-track" aria-hidden="true">
                    <span
                      className="bar-fill"
                      style={{ width: `${share(item.remaining, item.granted)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>{t("topUpsNone")}</p>
        )}
        <p>
          {summary.contactEmail ? (
            <a
              className="button button-secondary"
              href={askMoreHref(
                summary.contactEmail,
                t("askMoreSubject", { workspaceId: summary.workspaceId }),
              )}
            >
              {t("askMore")}
            </a>
          ) : (
            t("noContact")
          )}
        </p>

        <details className="plan-details">
          <summary>{t("details")}</summary>
          <h2>{t("whatCountsTitle")}</h2>
          <p>{t("whatCounts")}</p>
          <h2>{t("howChargedTitle")}</h2>
          <p>{t("howCharged")}</p>
          <p>
            {t("workspaceId")}: <code className="plan-id">{summary.workspaceId}</code>
          </p>
          {summary.contactEmail ? (
            <p>
              <a href={`mailto:${summary.contactEmail}`}>
                {t("contact", { email: summary.contactEmail })}
              </a>
            </p>
          ) : null}
        </details>
      </>
    );
  }

  // The page's title names the section (spec 036a FR-017).
  return <div className="card settings-card-panel">{body}</div>;
}
