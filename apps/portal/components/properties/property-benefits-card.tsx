"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyBenefits } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";

const day = (locale: string, date: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );

/**
 * Guidesk Benefits on the property page (spec 028 FR-026, FR-027): the zone from the distrito,
 * «Completa el distrito» when a Costa Rica house has none, and today's stay with its code.
 */
export function PropertyBenefitsCard({
  locale,
  propertyId,
}: {
  locale: string;
  propertyId: string;
}) {
  const t = useTranslations("benefits");
  const workspace = useWorkspace();
  const id = useId();
  const [data, setData] = useState<PropertyBenefits | null>(null);

  useEffect(() => {
    if (!workspace) return;
    let active = true;
    workspace.api
      .get<PropertyBenefits>(`/properties/${propertyId}/benefits`)
      .then((body) => active && setData(body))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [workspace, propertyId]);

  if (!data) return null;
  return (
    <section className="card property-benefits" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      {data.needsDistrict ? (
        <div className="alert alert-warning">
          <p>
            <strong>{t("card.needsDistrict")}</strong>
          </p>
          <p>{t("card.needsDistrictBody")}</p>
          <p>
            <Link href={`/${locale}/properties/${propertyId}/details`}>{t("editHouse")}</Link>
          </p>
        </div>
      ) : data.outsideCostaRica ? (
        <p className="muted">{t("card.outside")}</p>
      ) : data.zone ? (
        <p>{t("card.zone", { name: data.zone.name })}</p>
      ) : (
        <p className="muted">{t("card.noZone")}</p>
      )}
      {data.zone ? (
        <>
          <h3>{t("card.today")}</h3>
          {data.today ? (
            <>
              <p className="muted">
                {t("card.dates", {
                  checkIn: day(locale, data.today.checkInDate),
                  checkout: day(locale, data.today.checkoutDate),
                })}
              </p>
              <p className="benefit-code">
                <span className="benefit-code-value" translate="no">
                  {data.today.code ?? t("card.noCode")}
                </span>
              </p>
              <p>
                <Link href={`/${locale}/calendar/stays/${data.today.stayId}`}>
                  {t("card.openStay")}
                </Link>
              </p>
            </>
          ) : (
            <p className="muted">{t("card.noStay")}</p>
          )}
        </>
      ) : null}
    </section>
  );
}
