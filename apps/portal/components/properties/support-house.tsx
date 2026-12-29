"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { HouseData, PropertyDetail, PropertyLimits } from "@guidesk/contracts";
import { requiredCodes } from "@guidesk/domain";
import { usdPrice } from "@/lib/support";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";

type Code = "gate" | "lockbox";

/** The codes a house shows to support: those its access method needs, and any still saved. */
function supportCodes(data: Pick<HouseData, "accessMethod" | "codes">): Code[] {
  const needed = requiredCodes(data.accessMethod);
  return (["gate", "lockbox"] as const).filter(
    (code) => needed.includes(code) || Boolean(data.codes[code]?.set),
  );
}

/**
 * A house's page during a support access (spec 046 FR-C34, drawing 4): «Datos y fotos» and «Guía»,
 * then each code and the Wi-Fi password as hidden with «Cambiar», which opens the house's data.
 * No stays, sharing, TV, calendar addresses or reveal history.
 */
export function SupportHouse({
  locale,
  propertyId,
  workspace,
}: {
  locale: string;
  propertyId: string;
  workspace: CurrentWorkspace;
}) {
  const t = useTranslations("support.house");
  const access = useTranslations("properties.house.access");
  const errors = useTranslations("errors");
  const [page, setPage] = useState<{ property: PropertyDetail; house: HouseData } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const base = `/properties/${propertyId}`;
    Promise.all([
      workspace.api.get<PropertyDetail>(base, controller.signal),
      workspace.api.get<HouseData>(`${base}/house`, controller.signal),
    ])
      .then(([property, house]) => {
        if (!controller.signal.aborted) setPage({ property, house });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, propertyId]);

  if (failed) return <p className="alert alert-error">{errors("internal_error")}</p>;
  if (!page) return <LoadingSkeleton label={t("loading")} />;

  const base = `/${locale}/properties/${propertyId}`;
  const hidden = (set: boolean, feminine: boolean) =>
    set ? (
      <>
        <span aria-hidden="true">••••</span> {t(feminine ? "hiddenFeminine" : "hidden")}
      </>
    ) : (
      t("notSet")
    );

  return (
    <>
      <h1>{page.property.name}</h1>
      <ul className="support-house">
        <li className="card">
          <Link href={`${base}/details`} className="support-house-link">
            <span className="support-house-title">{t("data")}</span>
            <span className="muted">{t("dataHint")}</span>
          </Link>
        </li>
        <li className="card">
          <Link href={`${base}/guide`} className="support-house-link">
            <span className="support-house-title">{t("guide")}</span>
            <span className="muted">{t("guideHint")}</span>
          </Link>
        </li>
        {supportCodes(page.house).map((code) => (
          <li key={code} className="card">
            <p className="support-house-title" id={`support-${code}`}>
              {access(`code.${code}`)}
            </p>
            <p className="muted">
              {hidden(Boolean(page.house.codes[code]?.set), false)} ·{" "}
              <Link
                href={`${base}/details#house-accessMethod`}
                aria-describedby={`support-${code}`}
              >
                {access("change")}
              </Link>
            </p>
          </li>
        ))}
        <li className="card">
          <p className="support-house-title" id="support-wifi">
            {t("wifi")}
          </p>
          <p className="muted">
            {hidden(Boolean(page.house.wifi.password?.set), true)} ·{" "}
            <Link
              href={`${base}/details#house-wifi-password-value`}
              aria-describedby="support-wifi"
            >
              {access("change")}
            </Link>
          </p>
        </li>
      </ul>
    </>
  );
}

/**
 * Above «Crear propiedad» in a support access (FR-C17): the plan the new house gets and its price,
 * or that the account has no room for one. Support never picks the plan.
 */
export function SupportPlanLine({
  locale,
  nextHouse,
}: {
  locale: string;
  nextHouse: PropertyLimits["nextHouse"];
}) {
  const t = useTranslations("support.newHouse");
  const plans = useTranslations("plan.names");
  if (nextHouse === undefined) return null;
  if (nextHouse === null) return <p className="alert alert-warning">{t("noRoom")}</p>;
  return (
    <p className="muted" role="status">
      {nextHouse.priceCents === 0
        ? t("free", { plan: plans(nextHouse.plan) })
        : t("paid", { plan: plans(nextHouse.plan), price: usdPrice(locale, nextHouse.priceCents) })}
    </p>
  );
}
