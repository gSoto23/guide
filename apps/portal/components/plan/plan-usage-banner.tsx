"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { aiState, formatRenewal, unpaidCharge } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * What the account's plan needs, on every signed-in page for owners and admins and checked again on
 * each navigation: a month that could not be charged (spec 034b FR-019), and the month's AI replies
 * at 80% or more (feature 011 FR-015): a warning, used up with a top-up still answering, or the AI
 * paused with no top-up (feature 019 FR-013). Loaded on demand, so its code is in no route's initial
 * JavaScript.
 */
export function PlanUsageBanner({ locale }: { locale: string }) {
  const t = useTranslations("plan");
  const workspace = useWorkspace();
  const pathname = usePathname();
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const api = workspace?.canManage ? workspace.api : null;

  useEffect(() => {
    if (!api) {
      setSummary(null);
      return;
    }
    const controller = new AbortController();
    api
      .get<PlanSummary>("/plan", controller.signal)
      .then(setSummary)
      .catch(() => {
        // The banner is a convenience; Plan and limits shows the full state.
      });
    return () => controller.abort();
  }, [api, pathname]);

  if (!summary) return null;
  const { aiReplies: ai, billing, topUps } = summary;
  const state = aiState(ai, topUps.balance);
  const unpaid = unpaidCharge(billing.open);
  const link = `/${locale}/settings/plan`;
  return (
    <>
      {unpaid ? (
        <p className="plan-banner plan-banner-reached" role="status">
          {t("bannerUnpaid", { amount: formatUsd(locale, unpaid.totalCents) })}{" "}
          {unpaid.state === "failed" ? `${t("bannerUnpaidCap", { limit: ai.limit })} ` : ""}
          <Link href={link}>
            {billing.canManage ? t(billing.card ? "bannerChangeCard" : "bannerAddCard") : t("link")}
          </Link>
        </p>
      ) : null}
      {state === "ok" ? null : (
        <p
          className={`plan-banner${state === "paused" ? " plan-banner-reached" : ""}`}
          role="status"
        >
          {state === "paused"
            ? t("bannerReached", { date: formatRenewal(locale, ai.resetsAt) })
            : state === "topUp"
              ? t("bannerTopUp", { left: topUps.balance })
              : t("bannerWarning", { left: ai.limit - ai.used, limit: ai.limit })}{" "}
          <Link href={link}>{t("link")}</Link>
        </p>
      )}
    </>
  );
}
