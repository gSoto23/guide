"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Plan, PlanSummary, PropertyDetail, PropertyLimits } from "@guidesk/contracts";
import { factsFieldErrors, problemNumber, problemOf } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useWorkspace } from "@/lib/use-workspace";
import { PlanLink } from "../plan/plan-link";
import { CoreFactsForm, type CoreFactsBody } from "./core-facts-form";
import { LoadingSkeleton } from "../loading-skeleton";
import { SupportPlanLine } from "./support-house";

// Only the owner has it, so the page does not carry it up front (Performance Budget).
const NewHousePlan = dynamic(() => import("../plan/new-house-plan").then((m) => m.NewHousePlan), {
  ssr: false,
});

const KNOWN_ERRORS = new Set([
  "card_required",
  "plan_limit_reached",
  "workspace_pending_deletion",
  "mfa_enrollment_required",
  "step_up_required",
  "forbidden",
  "network",
]);

/**
 * A blank property (US1): the confirmation step, then the new property's page. The page renders the
 * heading on the server (first paint), so this renders only what needs the workspace.
 */
export function BlankProperty({
  locale,
  mapsKey,
  nonce,
}: {
  locale: string;
  /** Spec 026 (FR-022): the pin picker's Maps key (null: shortcuts only) and the CSP nonce. */
  mapsKey: string | null;
  nonce?: string;
}) {
  const t = useTranslations("properties");
  const errors = useTranslations("errors");
  const router = useRouter();
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>();
  const [message, setMessage] = useState<string | null>(null);
  // The message is the plan's property limit: owners and admins get a link to the plan (feature 011).
  const [atLimit, setAtLimit] = useState(false);
  // Spec 034b US2: the owner with a card picks the new house's plan.
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [plan, setPlan] = useState<Plan | "">("");
  const ownerApi = workspace?.role === "owner" ? workspace.api : null;
  // Spec 046 FR-C17: Guidesk support sees the plan the house gets instead of choosing one.
  const support = workspace?.role === "support";
  const supportApi = support ? workspace.api : null;
  const [nextHouse, setNextHouse] = useState<PropertyLimits["nextHouse"]>(undefined);

  useEffect(() => {
    if (!ownerApi) return;
    const controller = new AbortController();
    ownerApi.get<PlanSummary>("/plan", controller.signal).then(setSummary, () => undefined);
    return () => controller.abort();
  }, [ownerApi]);

  useEffect(() => {
    if (!supportApi) return;
    const controller = new AbortController();
    supportApi.get<PropertyLimits>("/properties/limits", controller.signal).then(
      (limits) => setNextHouse(limits.nextHouse ?? null),
      () => undefined,
    );
    return () => controller.abort();
  }, [supportApi]);

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  if (!workspace.canManage) return <p className="muted">{t("start.notAllowed")}</p>;

  async function create(body: CoreFactsBody): Promise<boolean> {
    setMessage(null);
    setAtLimit(false);
    setFieldErrors(undefined);
    try {
      // A second factor is asked for once the workspace has 3 properties (FR-048).
      const created = await run(() =>
        workspace!.api.post<PropertyDetail>(
          "/properties",
          { ...body, source: "manual", ...(plan ? { plan } : {}) },
          { idempotent: true },
        ),
      );
      if (!created) return false;
      router.push(`/${locale}/properties/${created.id}`);
      return true;
    } catch (error) {
      const problem = problemOf(error);
      const fields = factsFieldErrors(problem);
      if (fields) setFieldErrors(fields);
      else if (problem?.code === "plan_limit_reached" && support) {
        setNextHouse(null);
      } else if (problem?.code === "plan_limit_reached") {
        setMessage(t("limits.reached", { limit: problemNumber(problem, "limit") ?? 2 }));
        setAtLimit(true);
      } else {
        setAtLimit(problem?.code === "card_required");
        setMessage(
          errors(problem && KNOWN_ERRORS.has(problem.code) ? problem.code : "internal_error"),
        );
      }
      return false;
    }
  }

  return (
    <>
      {message ? (
        <p className="alert alert-error" role="alert">
          {message} {atLimit ? <PlanLink locale={locale} /> : null}
        </p>
      ) : null}
      <CoreFactsForm
        api={workspace.api}
        locale={locale}
        draftKey={`blank-property:${workspace.workspaceId}`}
        fieldErrors={fieldErrors}
        onSubmit={create}
        picker={{ mapsKey, nonce }}
      >
        {support ? (
          <SupportPlanLine locale={locale} nextHouse={nextHouse} />
        ) : summary ? (
          <NewHousePlan locale={locale} summary={summary} value={plan} onChange={setPlan} />
        ) : null}
      </CoreFactsForm>
      {dialog}
    </>
  );
}
