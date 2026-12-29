import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import guestEn from "@guidesk/i18n/messages/guest.en.json";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import { guestCssHash } from "@guidesk/guest-ui/styles";
import { StaffGuideView } from "@/components/admin/staff-guide-view";
import { mapsKeyOf } from "@/lib/google-maps";

// The guest's labels in both guide languages, read on the server, as the host's preview does.
const CATALOGS = { es: guestEs, en: guestEn };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * «Ver la guía» in Admin (spec 047 part A): a house's published guide, read-only. It opens in the
 * guide language asked for, else in the admin's own language when the guide has it, else in the
 * guide's main language (the API decides the last step).
 */
export default async function StaffGuidePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; workspaceId: string; propertyId: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { locale, workspaceId, propertyId } = await params;
  const { lang } = await searchParams;
  setRequestLocale(locale);
  if (!UUID.test(workspaceId) || !UUID.test(propertyId)) notFound();
  const asked = lang === "es" || lang === "en" ? lang : locale === "en" ? "en" : "es";
  return (
    <StaffGuideView
      key={`${workspaceId}-${propertyId}`}
      locale={locale}
      workspaceId={workspaceId}
      propertyId={propertyId}
      lang={asked}
      catalogs={CATALOGS}
      // ADR-0011, spec 047 FR-A06: the map in «Cómo llegar», as on the guest page.
      mapsKey={mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)}
      stylesheet={`/${locale}/guest-ui.css?v=${guestCssHash}`}
    />
  );
}
