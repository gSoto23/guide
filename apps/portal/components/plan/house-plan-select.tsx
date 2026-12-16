"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { Plan, PlanProperty, PlanSummary } from "@guidesk/contracts";
import { PLANS, planRefusal } from "@/lib/plan";
import { problemOf, type WorkspaceApi } from "@/lib/properties-api";
import { formatUsd } from "@/lib/provider/format";
import { useStepUp } from "@/lib/use-step-up";
import { useConfirm } from "../confirm-dialog";

/**
 * The owner changes a house's plan (spec 034b US2), on «Plan» and on the house's page: a list that
 * says what the plan costs before anything changes. Without a card, Pro and Business ask for one.
 */
export function HousePlanSelect({
  api,
  locale,
  house,
  summary,
  hintId,
  onSaved,
}: {
  api: WorkspaceApi;
  locale: string;
  house: PlanProperty;
  summary: PlanSummary;
  /** The visible line that says a change asks first (WCAG 3.2.2: the list opens a dialog). */
  hintId: string;
  onSaved: (summary: PlanSummary) => void;
}) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors");
  const confirm = useConfirm();
  const { run, dialog } = useStepUp();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function change(plan: Plan) {
    if (plan === house.plan) return;
    setSaved(false);
    const refusal = planRefusal(plan, summary);
    setRefused(refusal);
    if (refusal) return;
    const { firstMonth } = summary.billing;
    const price = plan === "pro" ? summary.prices.proCents : summary.prices.businessCents;
    const sure = await confirm({
      title: t("house.title", { name: house.name, plan: t(`names.${plan}`) }),
      body: [
        plan === "free" ? t("house.free") : t("house.paid", { amount: formatUsd(locale, price) }),
        firstMonth === null ? t("pilotNote") : plan === "free" ? t("house.daysUsed") : "",
      ]
        .join(" ")
        .trim(),
      action: t("house.action"),
    });
    if (!sure) return;
    setBusy(true);
    try {
      const next = await run(() => api.put<PlanSummary>(`/properties/${house.id}/plan`, { plan }));
      if (next) {
        setSaved(true);
        onSaved(next);
      }
    } catch (error) {
      setRefused(problemOf(error)?.code ?? "internal_error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label className="visually-hidden" htmlFor={`${id}-plan`}>
        {t("house.label", { name: house.name })}
      </label>
      <select
        id={`${id}-plan`}
        value={house.plan}
        disabled={busy}
        aria-describedby={refused ? `${hintId} ${id}-refused` : hintId}
        onChange={(event) => void change(event.target.value as Plan)}
      >
        {PLANS.map((plan) => (
          <option key={plan} value={plan}>
            {t(`names.${plan}`)}
          </option>
        ))}
      </select>
      <span role="status" className="visually-hidden">
        {saved ? t("house.saved", { name: house.name, plan: t(`names.${house.plan}`) }) : ""}
      </span>
      {refused ? (
        <span className="bar-note field-error" id={`${id}-refused`} role="alert">
          {refused === "card_required" ? (
            <>
              {t("cardNeeded")} <Link href={`/${locale}/settings/plan`}>{t("card.add")}</Link>
            </>
          ) : refused === "plan_limit_reached" ? (
            t("house.freeFull", { limit: summary.free.limit })
          ) : errors.has(refused) ? (
            errors(refused)
          ) : (
            errors("internal_error")
          )}
        </span>
      ) : null}
      {dialog}
    </>
  );
}
