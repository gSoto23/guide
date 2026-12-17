"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ShareOverview } from "@guidesk/contracts";
import { CopyButton } from "./copy-button";
import { RowMenu } from "@/components/row-menu";

/** «Enlace de la casa» (spec 038 FR-022, FR-023): the QR in view, the link and what to do with it. */
export function HouseLink({
  locale,
  propertyId,
  propertyName,
  link,
  opens,
  qrBase,
  onRegenerate,
}: {
  locale: string;
  propertyId: string;
  propertyName: string;
  link: NonNullable<ShareOverview["propertyLink"]>;
  opens: number;
  qrBase: string;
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
      {/* A new link has a new date, so the picture never stays on the old one. */}
      <img
        className="share-qr"
        src={`${qrBase}/qr.svg?v=${encodeURIComponent(link.createdAt)}`}
        alt={t("qr.alt", { property: propertyName })}
        width={132}
        height={132}
      />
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
      <div className="share-qr-actions">
        <Link
          className="button button-secondary"
          href={`/${locale}/properties/${propertyId}/share/poster`}
        >
          {t("qr.poster")}
        </Link>
        <RowMenu
          label={t("qr.download")}
          text={t("qr.download")}
          look="secondary"
          items={[
            { label: t("qr.png"), href: `${qrBase}/qr.png`, download: true },
            { label: t("qr.svg"), href: `${qrBase}/qr.svg`, download: true },
          ]}
        />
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
