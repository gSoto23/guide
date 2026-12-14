"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyDetail } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PropertyExtrasContactCard } from "./property-extras-contact";

const RemovePropertyDialog = dynamic(
  () => import("./remove-property-dialog").then((m) => m.RemovePropertyDialog),
  { ssr: false },
);

/**
 * A house's «Ajustes» tab (spec 032a FR-020): its own channel for extras requests and «Quitar
 * propiedad» with today's warnings, which only owners and admins see.
 */
export function PropertySettings({ locale, propertyId }: { locale: string; propertyId: string }) {
  const t = useTranslations("properties");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyDetail>(`/properties/${propertyId}`, controller.signal)
      .then(setProperty)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, propertyId]);

  if (failed) return <p className="alert alert-error">{errors("internal_error")}</p>;
  if (!workspace || !property) return <LoadingSkeleton label={t("loading")} />;
  const active = property.status === "active";
  return (
    <section aria-labelledby="property-settings-title">
      <h1 id="property-settings-title">{t("settings.title")}</h1>
      {active ? <PropertyExtrasContactCard workspace={workspace} propertyId={propertyId} /> : null}
      {workspace.canManage && active ? (
        removing ? (
          <RemovePropertyDialog
            locale={locale}
            api={workspace.api}
            propertyId={propertyId}
            name={property.name}
            onCancel={() => setRemoving(false)}
          />
        ) : (
          <p>
            <button
              type="button"
              className="button button-danger-quiet"
              onClick={() => setRemoving(true)}
            >
              {t("remove.open")}
            </button>
          </p>
        )
      ) : null}
      {!active ? <p className="muted">{t("settings.removed")}</p> : null}
    </section>
  );
}
