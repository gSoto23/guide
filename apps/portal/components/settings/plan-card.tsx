"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { costaRicaToday } from "@/lib/money";
import { chargingLine } from "@/lib/plan";
import type { WorkspaceApi } from "@/lib/properties-api";
import { formatLongDay, formatMonth, formatUsd } from "@/lib/provider/format";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PlanHouses } from "../plan/plan-houses";
import { PlanPrices } from "../plan/plan-prices";
import { RepliesCard } from "../plan/replies-card";
import { PaymentCard } from "./payment-card";
import { SectionHeader } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";

/**
 * «Plan» in Ajustes (spec 034a FR-011; spec 034b; spec 039, the founder's drawings 23 to 25): what
 * is unpaid; the month's AI replies with the reply packs, and the month's total with the card; each
 * active house's plan; and the price of each plan. The owner changes plans, the card and buys packs;
 * admins read them; the API refuses invitados too.
 */
export function PlanCard({ locale, workspace }: { locale: string; workspace: CurrentWorkspace }) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors");
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [message, setMessage] = useState<SectionNotice | null>(null);
  const [version, setVersion] = useState(0);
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

  return (
    <div className="plan-page">
      <SectionHeader locale={locale} section="plan" />
      <SectionMessage message={message} />
      {summary ? (
        <PlanView
          api={workspace.api}
          locale={locale}
          summary={summary}
          onMessage={setMessage}
          onSummary={setSummary}
          onReload={reload}
        />
      ) : message ? null : (
        <LoadingSkeleton label={t("loading")} />
      )}
    </div>
  );
}

/** The page once the summary is in. */
export function PlanView({
  api,
  locale,
  summary,
  onMessage,
  onSummary,
  onReload,
}: {
  api: WorkspaceApi;
  locale: string;
  summary: PlanSummary;
  onMessage: (message: SectionNotice | null) => void;
  onSummary: (summary: PlanSummary) => void;
  /** The card was removed: the summary is read again. */
  onReload: () => void;
}) {
  const t = useTranslations("plan");
  const id = useId();
  const { billing } = summary;
  const charging = chargingLine(locale, billing.firstMonth, costaRicaToday());
  const chargingText =
    charging.key === "chargesFrom"
      ? t("chargesFrom", { date: charging.date })
      : t(charging.key === "pilotNote" ? "pilotShort" : charging.key);

  return (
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

      <div className="plan-figures">
        <RepliesCard
          api={api}
          locale={locale}
          summary={summary}
          onMessage={onMessage}
          onSummary={onSummary}
        />
        <section className="card plan-figure" aria-labelledby={`${id}-total`}>
          <h2 id={`${id}-total`}>{t("totalTitle")}</h2>
          <p className="plan-value">{formatUsd(locale, summary.totalCents)}</p>
          <p className="muted">
            {t("houses", { count: summary.properties.length })} {chargingText}
          </p>
          <PaymentCard
            api={api}
            locale={locale}
            billing={billing}
            onMessage={onMessage}
            onChanged={onReload}
          />
        </section>
      </div>
      {billing.canManage && billing.card ? null : (
        <p className="setting-note">{t(billing.canManage ? "card.safe" : "card.ownerOnly")}</p>
      )}

      <PlanHouses api={api} locale={locale} summary={summary} onSaved={onSummary} />
      <PlanPrices locale={locale} summary={summary} />
    </>
  );
}
