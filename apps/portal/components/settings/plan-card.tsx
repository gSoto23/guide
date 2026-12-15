"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { askMoreHref, formatDay, formatMoment, formatRenewal, share } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";
import type { CurrentWorkspace } from "@/lib/use-workspace";

/**
 * «Plan» in Ajustes (spec 034a FR-011; spec 032c US2; feature 019 US4): «Plan por propiedad» with
 * each active house's plan and monthly price, the total, «Respuestas de IA: X de Y este mes» with
 * its bar, «Free: X de 2» and where new houses go, the top-ups with their expiry and how to ask for
 * more, «Cambiar plan» (a mail to Guidesk in 034a) and «Detalles del plan». Owners and admins
 * only; the API refuses invitados too.
 */
export function PlanCard({ locale, workspace }: { locale: string; workspace: CurrentWorkspace }) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors");
  const id = useId();
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<PlanSummary>("/plan", controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace]);

  const titleId = `${id}-title`;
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
    const { aiReplies, free, topUps } = summary;
    // Replies above the month's allowance came from top-ups (or were already in flight).
    const fromTopUps = Math.max(0, aiReplies.used - aiReplies.limit);
    const replyNotes = [
      aiReplies.source === "custom" ? t("custom") : t("repliesRule"),
      ...(fromTopUps > 0 ? [t("fromTopUps", { count: fromTopUps })] : []),
      t("resets", { date: formatRenewal(locale, aiReplies.resetsAt) }),
    ];
    body = (
      <>
        <h3 id={`${id}-houses`}>{t("perHouseTitle")}</h3>
        {summary.properties.length === 0 ? (
          <p className="muted">{t("noHouses")}</p>
        ) : (
          <ul className="bar-list" aria-labelledby={`${id}-houses`}>
            {summary.properties.map((house) => (
              <li key={house.id} className="bar-row">
                <span>{house.name}</span>
                <span className="bar-value">
                  <span className="badge badge-neutral">{t(`names.${house.plan}`)}</span>{" "}
                  {t("price", { amount: formatUsd(locale, house.priceCents) })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p>
          <strong>{t("total", { amount: formatUsd(locale, summary.totalCents) })}</strong>
        </p>
        {/* Spec 034b B6: nothing is charged until staff set the first billing month. */}
        <p className="muted">{t("pilotNote")}</p>
        {summary.prices.volume ? <p className="muted">{t("volume")}</p> : null}
        <ul className="bar-list">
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
              {summary.extraPropertyPlan
                ? t("extra", { plan: t(`names.${summary.extraPropertyPlan}`) })
                : t("extraNone")}
            </span>
          </li>
        </ul>
        {summary.changedAt ? (
          <p className="muted">{t("changed", { date: formatMoment(locale, summary.changedAt) })}</p>
        ) : null}
        <p>
          {summary.contactEmail ? (
            <a
              className="button button-secondary"
              href={askMoreHref(
                summary.contactEmail,
                t("changeSubject", { workspaceId: summary.workspaceId }),
              )}
            >
              {t("changePlan")}
            </a>
          ) : (
            t("noContact")
          )}
        </p>

        <h3>{t("topUpsTitle")}</h3>
        <p className="muted">{t("topUpsIntro")}</p>
        {topUps.balance > 0 ? (
          <>
            <p>{t("topUpsBalance", { balance: topUps.balance })}</p>
            <ul className="bar-list">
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
          <h3>{t("whatCountsTitle")}</h3>
          <p>{t("whatCounts")}</p>
          <h3>{t("changePlan")}</h3>
          <p>{t("changeBody")}</p>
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

  return (
    <section id="plan" className="card settings-card-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{t("title")}</h2>
      {body}
    </section>
  );
}
