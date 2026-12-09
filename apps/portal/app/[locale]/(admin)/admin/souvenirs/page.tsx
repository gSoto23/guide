import { setRequestLocale } from "next-intl/server";
import { SouvenirCatalog } from "@/components/admin/souvenir-catalog";

/** «Catálogo de souvenirs» (spec 027 US5, screen A3). */
export default async function SouvenirsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SouvenirCatalog locale={locale} />;
}
