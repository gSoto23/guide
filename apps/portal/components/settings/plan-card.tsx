"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { askMoreHref, formatDay, formatMoment, share } from "@/lib/plan";
import type { CurrentWorkspace } from "@/lib/use-workspace";

interface Row {
  key: "aiReplies" | "properties" | "seats";
  used: number;
  limit: number | null;
  notes: string[];
}

/**
 * «Plan» in Ajustes (spec 032c US2; feature 011 US4, feature 019 US4): the workspace's plan,
 * «Respuestas de IA: X de Y este mes» with its bar, houses and seats, the top-ups with their expiry
 * and how to ask for more, and «Detalles del plan» (what counts as a reply, how to change the
 * plan). Per-house plans and the card on file come with spec 034. Owners and admins only; the API
 * refuses invitados too.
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
    const { limits, topUps } = summary;
    // Replies above the month's allowance came from top-ups (or were already in flight).
    const fromTopUps = Math.max(0, limits.aiReplies.used - limits.aiReplies.limit);
    const over = (used: number, limit: number | null) => limit !== null && used > limit;
    const rows: Row[] = [
      {
        key: "aiReplies",
        used: Math.min(limits.aiReplies.used, limits.aiReplies.limit),
        limit: limits.aiReplies.limit,
        notes: [
          ...(limits.aiReplies.source === "custom" ? [t("custom")] : []),
          ...(limits.aiReplies.perProperty
            ? [
                t("pooled", {
                  perProperty: limits.aiReplies.perProperty,
                  minimum: limits.aiReplies.minimum ?? limits.aiReplies.perProperty,
                }),
              ]
            : []),
          ...(fromTopUps > 0 ? [t("fromTopUps", { count: fromTopUps })] : []),
          t("resets", { date: formatMoment(locale, limits.aiReplies.resetsAt) }),
        ],
      },
      {
        key: "properties",
        used: limits.properties.used,
        limit: limits.properties.limit,
        notes: [
          ...(limits.properties.source === "custom" ? [t("custom")] : []),
          ...(over(limits.properties.used, limits.properties.limit) ? [t("over")] : []),
        ],
      },
      {
        key: "seats",
        used: limits.seats.used,
        limit: limits.seats.limit,
        notes: [
          t("seatsHint", { members: limits.seats.members, pending: limits.seats.pending }),
          ...(limits.seats.source === "custom" ? [t("custom")] : []),
          ...(over(limits.seats.used, limits.seats.limit) ? [t("over")] : []),
        ],
      },
    ];
    body = (
      <>
        <p className="plan-name">
          <strong>{t("current", { plan: t(`names.${summary.plan}`) })}</strong>
          {summary.changedAt ? (
            <span className="muted">
              {" · "}
              {t("since", { date: formatMoment(locale, summary.changedAt) })}
            </span>
          ) : null}
        </p>
        <ul className="bar-list">
          {rows.map((row) => (
            <li key={row.key} className="bar-row">
              <span>{t(`limits.${row.key}`)}</span>
              <span className="bar-value">
                {row.limit === null
                  ? t("unlimited", { used: row.used })
                  : t(row.key === "aiReplies" ? "aiUsage" : "usage", {
                      used: row.used,
                      limit: row.limit,
                    })}
              </span>
              {row.limit === null ? null : (
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${share(row.used, row.limit)}%` }} />
                </span>
              )}
              {row.notes.map((note) => (
                <span key={note} className="bar-note muted">
                  {note}
                </span>
              ))}
            </li>
          ))}
        </ul>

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
          <h3>{t("changeTitle")}</h3>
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
