import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { WorkspaceContact } from "@guidesk/contracts";
import { formatPhone } from "@guidesk/domain";

/**
 * Where requests reach the host (spec 026 US3; spec 032c FR-017): the workspace's channels in one
 * line, edited in the Asistente card of «Ajustes». With both off, guests can ask only in the houses
 * with a contact of their own (`extrasChannels` in the API).
 */
export function RequestsRoute({ locale, contact }: { locale: string; contact: WorkspaceContact }) {
  const t = useTranslations("requests.route");
  // The number stays on one line.
  const number =
    contact.whatsappEnabled && contact.whatsappNumber
      ? formatPhone(contact.whatsappNumber).replaceAll(" ", "\u00a0")
      : null;
  const email = contact.emailEnabled ? contact.email : null;
  const b = (chunks: ReactNode) => <strong>{chunks}</strong>;
  return (
    <p>
      {number && email
        ? t.rich("both", { b, number, email })
        : number
          ? t.rich("whatsapp", { b, number })
          : email
            ? t.rich("email", { b, email })
            : t("none")}
      {" · "}
      <Link href={`/${locale}/settings/assistant`}>{t("change")}</Link>
    </p>
  );
}
