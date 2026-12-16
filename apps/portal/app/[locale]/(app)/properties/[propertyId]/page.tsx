import { setRequestLocale } from "next-intl/server";
import { PropertyFacts } from "@/components/properties/property-facts";

/**
 * A house's Resumen (spec 032a US3, screen H5; founder 2026-12-16): the header, one notice, today's
 * stay, the month and the guide's link, then the house's data.
 */
export default async function PropertyPage({
  params,
}: {
  params: Promise<{ locale: string; propertyId: string }>;
}) {
  const { locale, propertyId } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide property-page">
      <PropertyFacts locale={locale} propertyId={propertyId} />
    </main>
  );
}
