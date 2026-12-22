"use client";

import { useTranslations } from "next-intl";
import type { ShareOverview } from "@guidesk/contracts";
import { CopyButton } from "./copy-button";
import { RowMenu } from "@/components/row-menu";

/**
 * «Enlace de la casa» (spec 038 FR-022, FR-023): the link and what to do with it. Its QR and poster
 * gave way to the TV screen (spec 040 Part I).
 */
export function HouseLink({
  link,
  opens,
  onRegenerate,
}: {
  link: NonNullable<ShareOverview["propertyLink"]>;
  opens: number;
  /** Owners and admins only. */
  onRegenerate?: () => Promise<void>;
}) {
  const t = useTranslations("share");
  return (
    <div className="card share-house">
      <div className="share-house-text">
        <h2>{t("propertyLink.title")}</h2>
        <p className="muted">{t("propertyLink.body")}</p>
      </div>
      <p className="muted share-opens">{t("propertyLink.opens", { count: opens })}</p>
      <p className="share-url">
        <code>{link.url}</code>
      </p>
      <div className="share-link-actions">
        <CopyButton
          className="button button-primary"
          text={link.url}
          label={t("propertyLink.copy")}
          copiedLabel={t("propertyLink.copied")}
        />
        <a
          className="button button-secondary"
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("propertyLink.open")}
        </a>
      </div>
      {onRegenerate && (
        <RowMenu
          className="share-more"
          label={t("propertyLink.more")}
          items={[{ label: t("regenerate.action"), danger: true, onSelect: onRegenerate }]}
        />
      )}
    </div>
  );
}
