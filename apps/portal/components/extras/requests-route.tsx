import Link from "next/link";
import { useTranslations } from "next-intl";
import type { WorkspaceContact } from "@guidesk/contracts";

/**
 * Where requests reach the host (spec 026 US3; spec 032c FR-017; spec 039, drawing 17): the
 * workspace's channels in one sentence, with «Cambiar» to the Asistente card of «Ajustes». With both
 * off, guests can ask only in the houses with a contact of their own (`extrasChannels` in the API).
 */
export function RequestsRoute({ locale, contact }: { locale: string; contact: WorkspaceContact }) {
  const t = useTranslations("requests.route");
  const whatsapp = contact.whatsappEnabled && Boolean(contact.whatsappNumber);
  const email = contact.emailEnabled && Boolean(contact.email);
  return (
    <>
      {t(whatsapp && email ? "both" : whatsapp ? "whatsapp" : email ? "email" : "none")}{" "}
      <Link href={`/${locale}/settings/contacts`}>{t("change")}</Link>
    </>
  );
}
