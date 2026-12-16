"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ConfirmPropertiesResult, PropertyBenefits, PropertyDetail } from "@guidesk/contracts";
import { factsFieldErrors, problemNumber, problemOf } from "@/lib/properties-api";
import { propertyTabHref } from "@/lib/property-tabs";
import { useWide } from "@/lib/use-wide";
import { useWorkspace } from "@/lib/use-workspace";
import type { CoreFactsBody } from "./core-facts-form";
import { HouseSummary } from "./house-summary";
import { PropertyCoverCard } from "./property-cover";
import { TodayStayCard } from "./property-summary-cards";
import { SetupSteps } from "./setup-steps";
import { LoadingSkeleton } from "../loading-skeleton";
import { BackLink } from "../shell/back-link";

// Loaded after the facts, so the page stays inside its JavaScript budget (plan, Performance).
// Shown only while editing, so it isn't part of the page's first download (Performance Budget).
const CoreFactsForm = dynamic(() => import("./core-facts-form").then((m) => m.CoreFactsForm), {
  ssr: false,
});
const ListingContent = dynamic(() => import("./listing-content").then((m) => m.ListingContent), {
  ssr: false,
});
const StaysList = dynamic(() => import("./stays-list").then((m) => m.StaysList), { ssr: false });
// Spec 032a FR-016 to FR-019: the side cards load after the facts.
const PropertySummaryAside = dynamic(
  () => import("./property-summary-aside").then((m) => m.PropertySummaryAside),
  { ssr: false },
);

/** The two blocks that moved to the house's «Calendario» (founder 2026-12-16). */
const MOVED_ANCHORS = new Set(["#calendars-title", "#stays-title"]);

/**
 * A property's Resumen (FR-005, T046; spec 032a FR-015 to FR-019): its facts in the property's
 * time zone, editable by owners and admins, read-only for agents, and the next step toward the
 * guide (spec 003). From 1024 px the cover and the summary cards (the guide, today's stay, this
 * month, the property link) sit in a side column (feature 017 FR-016); on phones they follow the
 * facts, but a stay that covers today comes right after the name (V1 H5, founder 2026-12-15). The
 * calendar links and the stays are in «Calendario»; a removed house, which has no calendar, keeps
 * its stays here.
 */
export function PropertyFacts({ locale, propertyId }: { locale: string; propertyId: string }) {
  const t = useTranslations("properties");
  const errors = useTranslations("errors");
  const router = useRouter();
  const workspace = useWorkspace();
  const wide = useWide();
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [benefits, setBenefits] = useState<PropertyBenefits | null>(null);
  const [editing, setEditing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>();
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  // Bumped after a facts edit, so the house summary shows the new address (spec 026, FR-016).
  const [houseVersion, setHouseVersion] = useState(0);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    // Both before the first paint, so today's stay never pushes the page down on a phone.
    Promise.all([
      workspace.api.get<PropertyDetail>(`/properties/${propertyId}`, controller.signal),
      workspace.api
        .get<PropertyBenefits>(`/properties/${propertyId}/benefits`, controller.signal)
        .catch(() => null),
    ])
      .then(([detail, today]) => {
        setBenefits(today);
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

  if (!workspace || (!property && !message)) return <LoadingSkeleton label={t("loading")} />;
  if (!property) return <p className="alert alert-error">{message?.text}</p>;

  async function save(body: CoreFactsBody): Promise<boolean> {
    setFieldErrors(undefined);
    setMessage(null);
    try {
      const updated = await workspace!.api.patch<PropertyDetail>(`/properties/${propertyId}`, body);
      setProperty(updated);
      setEditing(false);
      setHouseVersion((version) => version + 1);
      setMessage({ kind: "info", text: t("detail.saved") });
      return true;
    } catch (error) {
      const problem = problemOf(error);
      const fields = factsFieldErrors(problem);
      if (fields) setFieldErrors(fields);
      else
        setMessage({
          kind: "error",
          text: errors(problem?.code === "forbidden" ? "forbidden" : "internal_error"),
        });
      return false;
    }
  }

  async function confirm() {
    setMessage(null);
    try {
      const result = await workspace!.api.post<ConfirmPropertiesResult>("/properties/confirm", {
        propertyIds: [propertyId],
      });
      const updated = await workspace!.api.get<PropertyDetail>(`/properties/${propertyId}`);
      setProperty(updated);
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
      setProperty(restored);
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
  const notSet = t("detail.notSet");
  const missing = property.missingFacts.map((fact) => t(`factNames.${fact}`)).join(", ");
  const zone = property.timeZone ?? notSet;
  const todayFirst = !wide && !removed && Boolean(benefits?.today);
  const aside = removed ? null : (
    <div className="property-aside">
      <PropertySummaryAside
        locale={locale}
        propertyId={propertyId}
        name={property.name}
        benefits={benefits}
        withToday={!todayFirst}
      />
    </div>
  );

  return (
    <>
      <BackLink href={`/${locale}/properties`} label={t("detail.back")} />
      {/* On a phone the name and status come before the photo (spec 036a FR-027), and the summary
          cards after them (V1 H5); from 1024 px a grid puts the cover and the summary
          cards in a side column (feature 017 FR-016). */}
      <div className="property-layout">
        <div className="property-header">
          <h1>{property.name}</h1>
          <p className="property-meta">
            <span
              className={`badge ${property.setupStatus === "ready" ? "badge-success" : "badge-waiting"}`}
            >
              {t(`setupStatus.${property.setupStatus}`)}
            </span>
            <span className="badge">{t(`source.${property.source}`)}</span>
          </p>
        </div>
        {todayFirst ? (
          <TodayStayCard locale={locale} propertyId={propertyId} benefits={benefits} />
        ) : null}
        {!removed ? (
          <div className="property-cover-area">
            <PropertyCoverCard
              propertyId={propertyId}
              cover={property.cover ?? null}
              canManage={workspace.canManage}
            />
          </div>
        ) : null}
        <div className="property-body">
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
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => void restore()}
                >
                  {t("removed.restore")}
                </button>
              ) : null}
            </div>
          ) : null}
          {missing && !removed ? (
            <p className="alert alert-info">{t("detail.missing", { facts: missing })}</p>
          ) : null}
          {property.setupStatus === "to_confirm" && workspace.canManage && !removed ? (
            <div className="card">
              <p>{t("detail.toConfirm")}</p>
              <button
                type="button"
                className="button button-primary"
                onClick={() => void confirm()}
              >
                {t("detail.confirm")}
              </button>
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
          {workspace.canManage && !removed ? (
            <SetupSteps locale={locale} property={property} />
          ) : null}
          <h2 id="property-facts">{t("detail.facts")}</h2>
          {editing ? (
            <>
              <CoreFactsForm
                api={workspace.api}
                locale={locale}
                draftKey={`property:${propertyId}`}
                propertyId={propertyId}
                submitLabel={t("detail.save")}
                fieldErrors={fieldErrors}
                initial={{
                  name: property.name,
                  addressLine1: property.addressLine1 ?? "",
                  addressUnit: property.addressUnit ?? "",
                  city: property.city ?? "",
                  region: property.region ?? "",
                  postalCode: property.postalCode ?? "",
                  country: property.country ?? "",
                  timeZone: property.timeZone ?? "",
                  checkInTime: property.checkInTime ?? "",
                  checkoutTime: property.checkoutTime ?? "",
                  maxGuests: property.maxGuests ? String(property.maxGuests) : "",
                  guideLanguages: property.guideLanguages,
                  districtCode: property.districtCode ?? "",
                }}
                onSubmit={save}
              />
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setEditing(false)}
              >
                {t("detail.cancel")}
              </button>
            </>
          ) : (
            <>
              <dl className="facts-list">
                <dt>{t("detail.times")}</dt>
                <dd>
                  {t("detail.timesValue", {
                    checkIn: property.checkInTime ?? notSet,
                    checkout: property.checkoutTime ?? notSet,
                    zone,
                  })}
                </dd>
                <dt>{t("detail.guests")}</dt>
                <dd>{property.maxGuests ?? notSet}</dd>
                <dt>{t("detail.languages")}</dt>
                <dd>
                  {property.guideLanguages
                    .map((language) => t(`facts.languages.${language}`))
                    .join(", ")}
                </dd>
              </dl>
              {workspace.canManage && !removed ? (
                <div className="actions">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setEditing(true)}
                  >
                    {t("detail.edit")}
                  </button>
                </div>
              ) : !workspace.canManage ? (
                <p className="muted">{t("detail.readOnly")}</p>
              ) : null}
            </>
          )}
          {!removed ? (
            <HouseSummary
              api={workspace.api}
              locale={locale}
              propertyId={propertyId}
              canReveal={workspace.canManage}
              version={houseVersion}
            />
          ) : null}
          <ListingContent propertyId={propertyId} />
          {wide ? null : aside}
          {removed ? (
            <StaysList
              propertyId={propertyId}
              checkInTime={property.checkInTime}
              checkoutTime={property.checkoutTime}
              timeZone={property.timeZone}
            />
          ) : null}
        </div>
        {wide ? aside : null}
      </div>
    </>
  );
}
