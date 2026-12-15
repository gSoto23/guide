"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { GuideView } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { RowMenu, type RowMenuItem } from "@/components/row-menu";

/**
 * «Más» in the builder's header (spec 032b US5; spec 035 R2): Versiones, Traducciones, Datos
 * protegidos and, for owners and admins of a published guide, «Despublicar» in red, confirmed. It
 * is the shared row menu, so it opens downward and keeps the keys of a menu.
 */
export function MoreMenu({
  locale,
  propertyId,
  view,
  onUnpublished,
}: {
  locale: string;
  propertyId: string;
  view: GuideView;
  onUnpublished: () => Promise<void>;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const [error, setError] = useState<string | null>(null);

  async function unpublish() {
    if (!workspace) return;
    setError(null);
    try {
      await workspace.api.post(`/properties/${propertyId}/guide/unpublish`);
      await onUnpublished();
    } catch {
      setError(errors("internal_error"));
    }
  }

  const base = `/${locale}/properties/${propertyId}/guide`;
  const items: RowMenuItem[] = [
    { label: t("publish.versions"), href: `${base}/versions` },
    ...(view.languages.length > 1
      ? [{ label: t("translations.link"), href: `${base}/translations` }]
      : []),
    {
      label: t("builder.lockedFields", { count: view.lockedFields.length }),
      href: `${base}/locked-fields`,
    },
    ...(view.canEdit && view.status === "published"
      ? [
          {
            label: t("builder.unpublish"),
            danger: true,
            confirm: { title: t("publish.unpublishConfirm"), action: t("builder.unpublish") },
            onSelect: unpublish,
          },
        ]
      : []),
  ];
  return (
    <div>
      <RowMenu label={t("builder.more")} text={t("builder.more")} items={items} />
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
