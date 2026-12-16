"use client";

import { useCallback, useEffect, useId, useState } from "react";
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
import { LoadingSkeleton } from "../loading-skeleton";
import { HousePlanSelect } from "../plan/house-plan-select";
import { PaymentCard } from "./payment-card";
import { SectionHeader } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";
import { MoreRow, SettingGroup, SettingRow } from "./setting-rows";

/**
 * «Plan» in Ajustes (spec 034a FR-011; spec 034b; founder 2026-12-16): what is unpaid; the month's
 * total, the AI replies with their bar and the card; each active house's plan and price; then the
 * top-ups, with how to ask for more, and «Cómo se calcula» with everything behind the figures. The
 * owner changes plans and the card; admins read them; the API refuses invitados too.
 */
export function PlanCard({ locale, workspace }: { locale: string; workspace: CurrentWorkspace }) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors");
  const id = useId();
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [message, setMessage] = useState<SectionNotice | null>(null);
  const [version, setVersion] = useState(0);
  const [shown, setShown] = useState<"topUps" | "how" | null>(null);
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<PlanSummary>("/plan", controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage({ kind: "error", text: errors("internal_error") });
        }
      });
    return () => controller.abort();
  }, [workspace, version, errors]);

  const header = <SectionHeader locale={locale} section="plan" />;
  if (!summary) {
    return (
      <>
        {header}
        <SectionMessage message={message} />
        {message ? null : <LoadingSkeleton label={t("loading")} />}
      </>
    );
  }

  const { aiReplies, billing, free, topUps } = summary;
  const charging = chargingLine(locale, billing.firstMonth, costaRicaToday());
  const chargingText =
    charging.key === "chargesFrom" ? t("chargesFrom", { date: charging.date }) : t(charging.key);
  // Replies above the month's allowance came from top-ups (or were already in flight).
  const fromTopUps = Math.max(0, aiReplies.used - aiReplies.limit);
  const replyNotes = [
    ...(aiReplies.source === "payment_failed"
      ? [t("repliesUnpaid")]
      : aiReplies.source === "custom"
        ? [t("custom")]
        : []),
    ...(fromTopUps > 0 ? [t("fromTopUps", { count: fromTopUps })] : []),
    t("resets", { date: formatRenewal(locale, aiReplies.resetsAt) }),
  ];
  const toggle = (row: "topUps" | "how") => setShown((current) => (current === row ? null : row));

  return (
    <>
      {header}
      <SectionMessage message={message} />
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

      <div className="plan-figures">
        <section className="card plan-figure" aria-labelledby={`${id}-total`}>
          <h2 id={`${id}-total`}>{t("totalTitle")}</h2>
          <p className="plan-value">{formatUsd(locale, summary.totalCents)}</p>
          <p className="muted">{charging.key === "pilotNote" ? t("pilotShort") : chargingText}</p>
        </section>
        <section className="card plan-figure" aria-labelledby={`${id}-replies`}>
          <h2 id={`${id}-replies`}>{t("replies")}</h2>
          <p className="plan-value">
            {t.rich("repliesUsed", {
              used: Math.min(aiReplies.used, aiReplies.limit),
              limit: aiReplies.limit,
              of: (chunks) => <span className="plan-of">{chunks}</span>,
            })}
          </p>
          <span className="bar-track" aria-hidden="true">
            <span
              className="bar-fill"
              style={{ width: `${share(aiReplies.used, aiReplies.limit)}%` }}
            />
          </span>
          {replyNotes.map((note) => (
            <p key={note} className="muted">
              {note}
            </p>
          ))}
        </section>
        <PaymentCard
          api={workspace.api}
          locale={locale}
          billing={billing}
          onMessage={setMessage}
          onChanged={reload}
        />
      </div>
      {billing.canManage && billing.card ? null : (
        <p className="setting-note">{t(billing.canManage ? "card.safe" : "card.ownerOnly")}</p>
      )}

      <SettingGroup
        title={t("perHouseTitle")}
        note={
          <>
            {billing.canManage && summary.properties.length > 0 ? (
              <span id={`${id}-asks`}>{t("house.asksFirst")}</span>
            ) : null}{" "}
            {summary.prices.volume ? t("volume") : null}
          </>
        }
      >
        {summary.properties.length === 0 ? <SettingRow title={t("noHouses")} /> : null}
        {summary.properties.map((house) => (
          <SettingRow
            key={house.id}
            title={house.name}
            value={t("price", { amount: formatUsd(locale, house.priceCents) })}
            action={
              billing.canManage ? (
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
              )
            }
          />
        ))}
      </SettingGroup>

      <SettingGroup title={t("moreTitle")}>
        <MoreRow
          title={t("topUpsTitle")}
          value={
            topUps.balance > 0 ? t("topUpsBalance", { balance: topUps.balance }) : t("topUpsEmpty")
          }
          more={t("howToAsk")}
          expanded={shown === "topUps"}
          onClick={() => toggle("topUps")}
        >
          <p>{t("topUpsIntro")}</p>
          {topUps.balance > 0 ? (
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
        </MoreRow>
        <MoreRow
          title={t("how")}
          value={t("howHint")}
          expanded={shown === "how"}
          onClick={() => toggle("how")}
        >
          <h3>{t("howChargedTitle")}</h3>
          <p>
            {t("howCharged")} {chargingText}
          </p>
          <p>
            {t("estimate", {
              month: formatMonth(locale, billing.estimate.month),
              amount: formatUsd(locale, billing.estimate.totalCents),
            })}
          </p>
          {summary.changedAt ? (
            <p>{t("changed", { date: formatMoment(locale, summary.changedAt) })}</p>
          ) : null}
          {billing.canManage && billing.card ? (
            <>
              <h3>{t("card.title")}</h3>
              <p>
                {billing.canRemoveCard ? null : `${t("card.keep")} `}
                {t("card.safe")}
              </p>
            </>
          ) : null}
          <h3>{t("freeTitle")}</h3>
          <p>{t("free", { used: free.used, limit: free.limit })}</p>
          <span className="bar-track" aria-hidden="true">
            <span className="bar-fill" style={{ width: `${share(free.used, free.limit)}%` }} />
          </span>
          <p>
            {t("freeHint")}{" "}
            {billing.canManage && billing.card
              ? t("extraChoose")
              : summary.extraPropertyPlan
                ? t("extra", { plan: t(`names.${summary.extraPropertyPlan}`) })
                : t("extraNone")}
          </p>
          <h3>{t("whatCountsTitle")}</h3>
          <p>{t("repliesRule")}</p>
          <p>{t("whatCounts")}</p>
          <p className="muted">
            {t("workspaceId")}: <code className="plan-id">{summary.workspaceId}</code>
          </p>
          {summary.contactEmail ? (
            <p>
              <a href={`mailto:${summary.contactEmail}`}>
                {t("contact", { email: summary.contactEmail })}
              </a>
            </p>
          ) : null}
        </MoreRow>
      </SettingGroup>
    </>
  );
}
