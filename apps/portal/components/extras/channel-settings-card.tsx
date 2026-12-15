"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { WorkspaceContact } from "@guidesk/contracts";
import type { CurrentWorkspace } from "@/lib/use-workspace";

/**
 * «Cómo te llegan los pedidos» (spec 026 US3; spec 032c FR-017): which channels guests can send
 * extras requests to, and the urgent phone, read-only. They are edited in the Asistente card of
 * «Ajustes», which «Cambiar en Ajustes» opens.
 */
export function ChannelSettingsCard({
  locale,
  workspace,
}: {
  locale: string;
  workspace: CurrentWorkspace;
}) {
  const t = useTranslations("requests.contact");
  const errors = useTranslations("errors");
  const id = useId();
  const [contact, setContact] = useState<WorkspaceContact | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<WorkspaceContact>("/contact", controller.signal)
      .then(setContact)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace]);

  const channel = (enabled: boolean, value: string | null) =>
    enabled && value ? t("summary.on", { value }) : t("summary.off");

  return (
    <section className="card channel-settings" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      {failed ? (
        <p className="alert alert-error" role="alert">
          {errors("internal_error")}
        </p>
      ) : contact ? (
        <dl className="channel-summary">
          <dt>{t("summary.whatsapp")}</dt>
          <dd>
            {channel(
              contact.whatsappEnabled,
              contact.whatsappNumber ? `+${contact.whatsappNumber}` : null,
            )}
          </dd>
          <dt>{t("summary.email")}</dt>
          <dd>{channel(contact.emailEnabled, contact.email)}</dd>
          <dt>{t("urgentPhone")}</dt>
          <dd>{contact.urgentPhone ? `+${contact.urgentPhone}` : t("summary.noUrgent")}</dd>
        </dl>
      ) : null}
      <p>
        <Link className="link-row" href={`/${locale}/settings/assistant`}>
          {t("summary.change")}
          <span aria-hidden="true"> ›</span>
        </Link>
      </p>
    </section>
  );
}
