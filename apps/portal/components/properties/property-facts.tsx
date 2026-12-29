"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  ConfirmPropertiesResult,
  GuideView,
  HouseData,
  PlanSummary,
  PropertyBenefits,
  PropertyDetail,
  ShareOverview,
} from "@guidesk/contracts";
import { problemNumber, problemOf } from "@/lib/properties-api";
import { propertyTabHref } from "@/lib/property-tabs";
import { useWorkspace, type CurrentWorkspace } from "@/lib/use-workspace";
import { GuideNotice } from "./guide-notice";
import { HouseDataCard } from "./house-data-card";
import { PropertyHeader } from "./property-header";
import { PropertySummaryCards } from "./property-summary-cards";
import { SetupSteps } from "./setup-steps";
import { SupportHouse } from "./support-house";
import { LoadingSkeleton } from "../loading-skeleton";

// Loaded after the rest, so the page stays inside its JavaScript budget (plan, Performance).
const ListingContent = dynamic(() => import("./listing-content").then((m) => m.ListingContent), {
  ssr: false,
});
const StaysList = dynamic(() => import("./stays-list").then((m) => m.StaysList), { ssr: false });

/** The two blocks that moved to the house's «Calendario» (founder 2026-12-16). */
const MOVED_ANCHORS = new Set(["#calendars-title", "#stays-title"]);

/** What the page shows besides the property; a read that fails leaves its part out. */
interface Summary {
  benefits: PropertyBenefits | null;
  guide: GuideView | null;
  share: ShareOverview | null;
  house: HouseData | null;
  plan: PlanSummary | null;
}

async function readPage(
  { api, canManage }: CurrentWorkspace,
  propertyId: string,
  signal?: AbortSignal,
): Promise<[PropertyDetail, Summary]> {
  const base = `/properties/${propertyId}`;
  const read = <T,>(path: string) => api.get<T>(path, signal).catch(() => null);
  const [property, benefits, guide, share, house, plan] = await Promise.all([
    api.get<PropertyDetail>(base, signal),
    read<PropertyBenefits>(`${base}/benefits`),
    read<GuideView>(`${base}/guide`),
    read<ShareOverview>(`${base}/share`),
    read<HouseData>(`${base}/house`),
    // The API keeps the plan for owners and admins.
    canManage ? read<PlanSummary>("/plan") : null,
  ]);
  return [property, { benefits, guide, share, house, plan }];
}

/**
 * A property's Resumen (FR-005, T046; spec 032a FR-015 to FR-019; order of founder 2026-12-16):
 * the header with a small cover, one notice (the setup steps until the guide is published, then
 * what it still needs), three cards (today's stay, this month, the guide's link), and one card
 * with the house's data, which owners and admins edit and agents read. The calendar links and the
 * stays are in «Calendario»; a removed house, which has no calendar, keeps its stays here.
 */
export function PropertyFacts({ locale, propertyId }: { locale: string; propertyId: string }) {
  const workspace = useWorkspace();
  // Spec 046 FR-C34: during a support access the house has its own page (drawing 4).
  if (workspace?.role === "support") {
    return <SupportHouse locale={locale} propertyId={propertyId} workspace={workspace} />;
  }
  return <HostPropertyFacts locale={locale} propertyId={propertyId} />;
}

function HostPropertyFacts({ locale, propertyId }: { locale: string; propertyId: string }) {
  const t = useTranslations("properties");
  const errors = useTranslations("errors");
  const router = useRouter();
  const workspace = useWorkspace();
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    // Together, before the first paint, so no part pushes another one down.
    readPage(workspace, propertyId, controller.signal)
      .then(([detail, rest]) => {
        if (controller.signal.aborted) return;
        setSummary(rest);
        setProperty(detail);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const code = problemOf(error)?.code;
        setMessage({
          kind: "error",
          text: errors(code === "not_found" ? "not_found" : "internal_error"),
        });
      });
    return () => controller.abort();
  }, [workspace, propertyId, errors]);

  const active = property?.status === "active";
  useEffect(() => {
    const { hash } = window.location;
    if (active && MOVED_ANCHORS.has(hash)) {
      router.replace(`${propertyTabHref(locale, propertyId, "stays")}${hash}`);
    }
  }, [active, router, locale, propertyId]);

  if (!workspace || ((!property || !summary) && !message)) {
    return <LoadingSkeleton label={t("loading")} />;
  }
  if (!property || !summary) return <p className="alert alert-error">{message?.text}</p>;

  /** After a change of the facts, the address, the guide's score and the code may change too. */
  function changed(updated: PropertyDetail) {
    setProperty(updated);
    void readPage(workspace!, propertyId).then(
      ([detail, rest]) => {
        setProperty(detail);
        setSummary(rest);
      },
      () => undefined,
    );
  }

  async function confirm() {
    setMessage(null);
    try {
      const result = await workspace!.api.post<ConfirmPropertiesResult>("/properties/confirm", {
        propertyIds: [propertyId],
      });
      changed(await workspace!.api.get<PropertyDetail>(`/properties/${propertyId}`));
      setMessage({
        kind: "info",
        text: result.ready.includes(propertyId) ? t("detail.confirmed") : t("detail.stillMissing"),
      });
    } catch {
      setMessage({ kind: "error", text: errors("internal_error") });
    }
  }

  /** Restores a removed property within 30 days, if the plan has room (FR-045). */
  async function restore() {
    setMessage(null);
    try {
      const restored = await workspace!.api.post<PropertyDetail>(
        `/properties/${propertyId}/restore`,
      );
      changed(restored);
      setMessage({ kind: "info", text: t("removed.restored", { name: restored.name }) });
    } catch (error) {
      const problem = problemOf(error);
      setMessage({
        kind: "error",
        text:
          problem?.code === "plan_limit_reached"
            ? t("removed.limitReached", { limit: problemNumber(problem, "limit") ?? 2 })
            : problem?.code === "gone"
              ? t("removed.gone")
              : errors("internal_error"),
      });
    }
  }

  const removed = property.status === "removed";
  const missing = property.missingFacts.map((fact) => t(`factNames.${fact}`)).join(", ");
  const plan = summary.plan?.properties.find((item) => item.id === propertyId)?.plan ?? null;

  return (
    <div className="house-summary-page">
      <PropertyHeader
        locale={locale}
        property={property}
        plan={plan}
        canManage={workspace.canManage}
        onMessage={setMessage}
      />
      {removed ? (
        <div className="card">
          <p>
            {t("removed.banner", {
              date: property.purgeAfter
                ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
                    new Date(property.purgeAfter),
                  )
                : "",
            })}
          </p>
          {workspace.canManage ? (
            <button type="button" className="button button-primary" onClick={() => void restore()}>
              {t("removed.restore")}
            </button>
          ) : null}
        </div>
      ) : null}
      {message ? (
        <p
          className={`alert ${message.kind === "error" ? "alert-error" : "alert-info"}`}
          role="status"
        >
          {message.text}
        </p>
      ) : null}
      {missing && !removed ? (
        <p className="alert alert-info">{t("detail.missing", { facts: missing })}</p>
      ) : null}
      {property.setupStatus === "to_confirm" && workspace.canManage && !removed ? (
        <div className="card">
          <p>{t("detail.toConfirm")}</p>
          <button type="button" className="button button-primary" onClick={() => void confirm()}>
            {t("detail.confirm")}
          </button>
        </div>
      ) : null}
      {removed ? null : (
        <>
          <GuideNotice
            locale={locale}
            property={property}
            guide={summary.guide}
            canManage={workspace.canManage}
          />
          {workspace.canManage ? <SetupSteps locale={locale} property={property} /> : null}
          <PropertySummaryCards
            locale={locale}
            propertyId={propertyId}
            workspace={workspace}
            benefits={summary.benefits}
            share={summary.share}
            published={property.guide?.status === "published"}
          />
        </>
      )}
      <HouseDataCard
        api={workspace.api}
        locale={locale}
        property={property}
        house={removed ? null : summary.house}
        plan={summary.plan}
        canManage={workspace.canManage}
        onSaved={changed}
        onPlan={(next) => setSummary({ ...summary, plan: next })}
      />
      <ListingContent propertyId={propertyId} />
      {removed ? (
        <StaysList
          propertyId={propertyId}
          checkInTime={property.checkInTime}
          checkoutTime={property.checkoutTime}
        />
      ) : null}
    </div>
  );
}
