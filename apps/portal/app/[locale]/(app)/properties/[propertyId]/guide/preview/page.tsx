import { setRequestLocale } from "next-intl/server";
import { GuidePreviewView } from "@/components/guide/guide-preview";

/** «Vista previa» (feature 003 US3, FR-054; spec 032b US2, screen H7). */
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
  const safeView = view === "stay" || view === "outside" ? view : "property";
  const safeLang = lang === "es" || lang === "en" ? lang : undefined;
  return (
    <main>
      <GuidePreviewView
        locale={locale}
        propertyId={propertyId}
        source={safeSource}
        view={safeView}
        lang={safeLang}
      />
    </main>
  );
}
