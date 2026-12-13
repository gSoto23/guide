import { setRequestLocale } from "next-intl/server";
import { PropertyFacts } from "@/components/properties/property-facts";

/**
 * A house's Resumen (spec 032a US3, screen H5): the facts, the house data, listing content,
 * calendars and stays, with the guide, today's stay, this month and the property link beside them.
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
