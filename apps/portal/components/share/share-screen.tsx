"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ShareOverview } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { HouseLink } from "./house-link";
import { MessageTemplate } from "./message-template";
import { StaysCard } from "./stays-card";
import { TvCard } from "./tv-card";
import { useConfirm } from "@/components/confirm-dialog";

/**
 * Compartir (feature 004 H-16, FR-037 to FR-044; redesigned in spec 038 US3 and spec 040 Parts H
 * and I): the automated message to program in the booking platform first, then the house's link,
 * and for owners and admins the bookings with their personal links and the confirmation code, and
 * the house's TV screen.
 */
export function ShareScreen({ locale, propertyId }: { locale: string; propertyId: string }) {
  const t = useTranslations("share");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const workspace = useWorkspace();
  const [overview, setOverview] = useState<ShareOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const base = `/properties/${propertyId}/share`;

  const load = useCallback(async () => {
    if (!workspace) return;
    try {
      setOverview(await workspace.api.get<ShareOverview>(base));
    } catch {
      setError(errors("internal_error"));
    }
  }, [workspace, base, errors]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!workspace || !overview) {
    return error ? (
      <p className="alert alert-error" role="alert">
        {error}
      </p>
    ) : null;
  }

  async function regenerate() {
    if (!workspace) return;
    const confirmed = await ask({
      title: t("regenerate.confirm"),
      action: t("regenerate.action"),
      danger: true,
    });
    if (!confirmed) return;
    setError(null);
    try {
      await workspace.api.post(`${base}/property-link/regenerate`, { confirm: true });
      setNotice(t("regenerate.done"));
      await load();
    } catch (cause) {
      const code = problemOf(cause)?.code;
      setError(errors(code === "guide_not_published" ? code : "internal_error"));
    }
  }

  async function setConfirmation(required: boolean) {
    if (!workspace || !overview) return;
    setError(null);
    // Optimistic: the switch moves at once and returns if the change fails.
    setOverview({ ...overview, settings: { requireConfirmationCode: required } });
    try {
      await workspace.api.patch(`${base}/settings`, { requireConfirmationCode: required });
      await load();
    } catch {
      setOverview(overview);
      setError(errors("internal_error"));
    }
  }

  return (
    <section aria-labelledby="share-title" className="share">
      <h1 id="share-title">{t("title")}</h1>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      )}
      {!overview.published || !overview.propertyLink ? (
        <div className="card">
          <p>{t("notPublished")}</p>
          <Link
            className="button button-primary"
            href={`/${locale}/properties/${propertyId}/guide`}
          >
            {t("openGuide")}
          </Link>
        </div>
      ) : (
        <>
          {overview.templates && (
            <MessageTemplate
              locale={locale}
              templates={overview.templates}
              link={overview.propertyLink.url}
              bookings={Boolean(workspace.canManage && overview.stays && overview.settings)}
            />
          )}
          <HouseLink
            link={overview.propertyLink}
            opens={overview.opensLast30Days}
            onRegenerate={workspace.canManage ? regenerate : undefined}
          />
          {workspace.canManage && overview.stays && overview.settings && (
            <StaysCard
              locale={locale}
              propertyId={propertyId}
              stays={overview.stays}
              requireConfirmationCode={overview.settings.requireConfirmationCode}
              onConfirmationChange={setConfirmation}
              onChange={load}
            />
          )}
          {workspace.canManage && overview.tv && (
            <TvCard
              locale={locale}
              propertyId={propertyId}
              propertyName={overview.propertyName}
              tv={overview.tv}
              onChange={load}
            />
          )}
        </>
      )}
    </section>
  );
}
