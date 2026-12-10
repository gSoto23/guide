"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyBenefits } from "@guidesk/contracts";
import { BenefitCodeValue } from "@/components/calendar/benefit-code-block";
import { useWorkspace } from "@/lib/use-workspace";

const day = (locale: string, date: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );

/**
 * Guidesk Benefits on the property page (spec 028 FR-026, FR-027): the zone the pin gives (or none:
 * codes then start with the country code), «Marca la ubicación de la casa» for a house saved
 * before the pin was required, and today's stay with its code.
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
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!workspace) return;
    let active = true;
    workspace.api
      .get<PropertyBenefits>(`/properties/${propertyId}/benefits`)
      .then((body) => {
        if (active) setData(body);
      })
      .catch(() => {
        // Said on the card rather than hiding it, so a host is not left wondering (FR-026).
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [workspace, propertyId]);

  if (failed) {
    return (
      <section className="card property-benefits" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>{t("title")}</h2>
        <p className="muted" role="status">
          {t("card.loadFailed")}
        </p>
      </section>
    );
  }
  if (!data) return null;
  return (
    <section className="card property-benefits" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      {data.needsPin || data.needsCountry ? (
        <div className="alert alert-warning">
          <p>
            <strong>{t(data.needsPin ? "card.needsPin" : "card.needsCountry")}</strong>
          </p>
          <p>{t(data.needsPin ? "card.needsPinBody" : "card.needsCountryBody")}</p>
          <p>
            <Link href={`/${locale}/properties/${propertyId}/details`}>{t("editHouse")}</Link>
          </p>
        </div>
      ) : data.zone ? (
        <p>{t("card.zone", { name: data.zone.name })}</p>
      ) : (
        <p className="muted">{t("card.noZone")}</p>
      )}
      {!data.needsPin && !data.needsCountry ? (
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
              {data.today.code ? (
                <p className="benefit-code">
                  <BenefitCodeValue code={data.today.code} />
                </p>
              ) : (
                <p className="muted">{t("card.noCode")}</p>
              )}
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
