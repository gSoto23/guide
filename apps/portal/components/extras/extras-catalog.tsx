"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { ServiceRequestPage } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { ExtrasHeader } from "./extras-header";
import { HouseFilter, useExtrasHouses } from "./house-filter";
import { HouseExtras, type ExtrasMessage } from "./house-extras";

/** What the form leaves for the page it goes back to: «Guardado…», shown once. */
const SAVED_KEY = "guidesk.extras.saved";

export function rememberSaved(text: string): void {
  try {
    window.sessionStorage.setItem(SAVED_KEY, text);
  } catch {
    // Without storage the page just doesn't say it.
  }
}

/** The message the form left, if any; it is shown once. */
export function useSavedMessage(set: (message: ExtrasMessage) => void): void {
  useEffect(() => {
    try {
      const text = window.sessionStorage.getItem(SAVED_KEY);
      if (!text) return;
      window.sessionStorage.removeItem(SAVED_KEY);
      set({ kind: "success", text });
    } catch {
      // Nothing to show.
    }
  }, [set]);
}

/** The page's messages, polite, above the content. */
export function ExtrasStatus({ message }: { message: ExtrasMessage | null }) {
  return (
    <div role="status" aria-live="polite">
      {message && (
        <p className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

/**
 * Extras › Lo que ofreces (spec 039, drawings 18 and 21): each house's extras under its name, or
 * the chosen house's only. `?propertyId=` chooses one.
 */
export function ExtrasCatalog({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const extras = useTranslations("extras");
  const workspace = useWorkspace();
  const { houses, propertyId, choose } = useExtrasHouses(workspace);
  const id = useId();
  const [waiting, setWaiting] = useState<number | null>(null);
  const [message, setMessage] = useState<ExtrasMessage | null>(null);
  useSavedMessage(setMessage);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<ServiceRequestPage>("/service-requests?status=waiting", controller.signal)
      .then((page) => setWaiting(page.waiting))
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  if (!workspace) return null;
  const shown =
    propertyId === null
      ? null
      : (houses?.filter((house) => !propertyId || house.id === propertyId) ?? null);

  return (
    <section aria-labelledby={`${id}-title`}>
      <ExtrasHeader
        locale={locale}
        current="catalog"
        waiting={waiting}
        titleId={`${id}-title`}
        propertyId={propertyId ?? ""}
        canAdd={workspace.canManage}
        filter={<HouseFilter houses={houses} propertyId={propertyId ?? ""} onChoose={choose} />}
      />
      {workspace.canManage ? null : <p className="muted">{extras("readOnly")}</p>}
      <ExtrasStatus message={message} />
      {shown === null ? <LoadingSkeleton label={t("catalog.loading")} /> : null}
      {shown?.length === 0 ? (
        <p>
          {t("catalog.none")} <Link href={`/${locale}/properties`}>{t("catalog.properties")}</Link>
        </p>
      ) : null}
      {shown?.map((house) => (
        <HouseExtras
          key={house.id}
          locale={locale}
          house={house}
          from={propertyId ? "house" : "catalog"}
          heading
          onMessage={setMessage}
        />
      ))}
    </section>
  );
}
