import { setRequestLocale } from "next-intl/server";
import guestEn from "@guidesk/i18n/messages/guest.en.json";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import { guestCssHash } from "@guidesk/guest-ui/styles";
import { GuidePreviewView } from "@/components/guide/guide-preview";
import { mapsKeyOf } from "@/lib/google-maps";

// The guest's labels in both guide languages, read on the server (spec 032b FR-023, 032c R1).
const CATALOGS = { es: guestEs, en: guestEn };

/** «Vista previa» (feature 003 US3, FR-054; spec 032b US2, screen H7; spec 032c US3). */
export default async function GuidePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; propertyId: string }>;
  searchParams: Promise<{ source?: string; view?: string; lang?: string }>;
}) {
  const { locale, propertyId } = await params;
  const { source, view, lang } = await searchParams;
  setRequestLocale(locale);
  const safeSource =
    source === "published" || (source && /^[1-9]\d{0,5}$/.test(source)) ? source : "draft";
  // A host opens «Vista previa» to check the whole guide, so the stay view is the default; since
  // spec 040 FR-H05 the house's QR alone shows only the house (FR-H09a).
  const safeView = view === "property" || view === "outside" ? view : "stay";
  const safeLang = lang === "es" || lang === "en" ? lang : undefined;
  return (
    <main>
      <GuidePreviewView
        locale={locale}
        propertyId={propertyId}
        source={safeSource}
        view={safeView}
        lang={safeLang}
        catalogs={CATALOGS}
        // Spec 032c R3, ADR-0011: the map in «Cómo llegar», as on the guest page.
        mapsKey={mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)}
        stylesheet={`/${locale}/guest-ui.css?v=${guestCssHash}`}
      />
    </main>
  );
}
