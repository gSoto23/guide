"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon, plus } from "@guidesk/ui";
import { extraHref } from "@/lib/extras";
import { useWorkspace } from "@/lib/use-workspace";
import { PageHeader } from "@/components/shell/page-header";
import { ExtrasStatus, useSavedMessage } from "./extras-catalog";
import { HouseExtras, type ExtrasMessage } from "./house-extras";

/**
 * A property's own «Extras» tab (feature 008 US1, screen H-27): the house's cards as in Extras › Lo
 * que ofreces (spec 039), with «Nuevo extra»; the form opens on its own page and comes back here.
 */
export function PropertyExtras({ locale, propertyId }: { locale: string; propertyId: string }) {
  const t = useTranslations("extras");
  const requests = useTranslations("requests");
  const workspace = useWorkspace();
  const id = useId();
  const [message, setMessage] = useState<ExtrasMessage | null>(null);
  useSavedMessage(setMessage);
  if (!workspace) return null;
  return (
    <section aria-labelledby={`${id}-title`}>
      <PageHeader
        title={t("title")}
        titleId={`${id}-title`}
        help={t("intro")}
        action={
          workspace.canManage ? (
            <Link
              className="button button-primary extras-new"
              href={extraHref(locale, { propertyId, from: "property" })}
            >
              <Icon data={plus} size={18} />
              {requests("newExtra")}
            </Link>
          ) : null
        }
      />
      {workspace.canManage ? null : <p className="muted">{t("readOnly")}</p>}
      <ExtrasStatus message={message} />
      <HouseExtras
        locale={locale}
        house={{ id: propertyId, name: "" }}
        from="property"
        heading={false}
        onMessage={setMessage}
      />
    </section>
  );
}
