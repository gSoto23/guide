import { setRequestLocale } from "next-intl/server";
import { BusinessesList } from "@/components/admin/businesses-list";

/** «Comercios» (spec 027 US2, screen A2; spec 039 drawing 02): the network's businesses. */
export default async function BusinessesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BusinessesList locale={locale} />;
}
