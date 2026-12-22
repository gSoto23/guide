"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { aiState, askMoreHref, formatDay, formatRenewal, share } from "@/lib/plan";
import { problemOf, type WorkspaceApi } from "@/lib/properties-api";
import { formatMonthName, formatUsd } from "@/lib/provider/format";
import { useStepUp } from "@/lib/use-step-up";
import type { SectionNotice } from "../settings/section-message";
import { BuyPacksDialog } from "./buy-packs-dialog";

const CHIP = {
  ok: "badge-neutral",
  warning: "badge-waiting",
  topUp: "badge-waiting",
  paused: "badge-danger",
} as const;

/**
 * «Respuestas de IA» on «Plan» (spec 039, drawings 23 to 25): the month's replies, what is left and
 * when they renew; then the packs. The owner buys them where the gateway sells them (only the
 * simulated one, until billing starts); replies bought or given by Guidesk show with until when they
 * last. Where packs aren't on sale, the way to ask Guidesk for more stays (feature 019 FR-012).
 */
export function RepliesCard({
  api,
  locale,
  summary,
  onMessage,
  onSummary,
}: {
  api: WorkspaceApi;
  locale: string;
  summary: PlanSummary;
  onMessage: (message: SectionNotice | null) => void;
  onSummary: (summary: PlanSummary) => void;
}) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors");
  const { run, dialog } = useStepUp();
  const id = useId();
  const [buying, setBuying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noCard, setNoCard] = useState(false);
  const { aiReplies: ai, topUps, packs, billing } = summary;
  const state = aiState(ai, topUps.balance);
  const canBuy = billing.canManage && packs.available;

  // Not `disabled` while a purchase runs: closing the dialog gives the focus back to this button.
  function start() {
    if (busy) return;
    setNoCard(!billing.card);
    if (billing.card) setBuying(true);
  }

  async function pay(count: number) {
    setBuying(false);
    setBusy(true);
    onMessage(null);
    try {
      const next = await run(() => api.post<PlanSummary>("/billing/reply-packs", { packs: count }));
      if (next) {
        onSummary(next);
        onMessage({ kind: "success", text: t("pack.bought", { count: count * packs.replies }) });
      }
    } catch (error) {
      const code = problemOf(error)?.code ?? "internal_error";
      onMessage({
        kind: "error",
        text:
          code === "card_required"
            ? t("pack.cardNeeded")
            : errors.has(code)
              ? errors(code)
              : errors("internal_error"),
      });
    }
    setBusy(false);
  }

  const sourceNote =
    ai.source === "payment_failed" ? t("repliesUnpaid") : ai.source === "custom" ? t("custom") : "";
  const [first] = topUps.items;
  let action = null;
  if (canBuy) {
    action = (
      <button
        type="button"
        className={topUps.balance > 0 ? "button button-link" : "button button-primary"}
        aria-describedby={noCard ? `${id}-no-card` : undefined}
        aria-busy={busy || undefined}
        onClick={start}
      >
        {topUps.balance > 0 ? t("pack.buyMore") : t("pack.buy")}
      </button>
    );
  } else if (!packs.available) {
    action = summary.contactEmail ? (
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
      <span className="muted">{t("noContact")}</span>
    );
  }

  return (
    <section className="card plan-figure" aria-labelledby={`${id}-title`}>
      <div className="plan-figure-head">
        <h2 id={`${id}-title`}>
          {t("repliesOf", { month: formatMonthName(locale, ai.monthStart.slice(0, 7)) })}
        </h2>
        {/* With replies bought or given in reserve, what is left of the month isn't news (drawing
            25), until the reserve is what answers. */}
        {topUps.balance === 0 || state === "topUp" ? (
          <span className={`badge ${CHIP[state]}`}>
            {t("left", { count: Math.max(0, ai.limit - ai.used) })}
          </span>
        ) : null}
      </div>
      <p className="plan-value">
        {t.rich("repliesUsed", {
          used: Math.min(ai.used, ai.limit),
          limit: ai.limit,
          of: (chunks) => <span className="plan-of">{chunks}</span>,
        })}
      </p>
      <span className="bar-track plan-bar" aria-hidden="true">
        <span
          className={`bar-fill plan-bar-${state}`}
          style={{ width: `${share(ai.used, ai.limit)}%` }}
        />
      </span>
      <p className="muted">
        {[sourceNote, t("resetsShared", { date: formatRenewal(locale, ai.resetsAt) })]
          .filter(Boolean)
          .join(" ")}
      </p>
      <div className="plan-figure-foot plan-pack">
        <p className="plan-line">
          <strong>
            {topUps.balance > 0
              ? t("pack.extra", { count: topUps.balance })
              : packs.available
                ? t("pack.offer", {
                    replies: packs.replies,
                    amount: formatUsd(locale, packs.priceCents),
                  })
                : t("moreTitle")}
          </strong>
          <span className="muted">
            {first
              ? t(topUps.items.length > 1 ? "pack.firstUntil" : "pack.until", {
                  date: formatDay(locale, first.expiresAt),
                })
              : t("pack.hint")}
          </span>
        </p>
        {action}
        {noCard ? (
          <p className="bar-note field-error" id={`${id}-no-card`} role="alert">
            {t("pack.cardNeeded")}
          </p>
        ) : null}
      </div>
      {buying && billing.card ? (
        <BuyPacksDialog
          locale={locale}
          offer={packs}
          card={billing.card}
          onPay={(count) => void pay(count)}
          onClose={() => setBuying(false)}
        />
      ) : null}
      {dialog}
    </section>
  );
}
