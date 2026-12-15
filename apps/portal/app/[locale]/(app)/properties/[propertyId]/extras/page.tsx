import { setRequestLocale } from "next-intl/server";
import { PropertyExtras } from "@/components/extras/property-extras";

/** A property's extras catalog (feature 008 US1; screen H-27), under the property tabs. */
export default async function PropertyExtrasPage({
  params,
}: {
  params: Promise<{ locale: string; propertyId: string }>;
}) {
  const { locale, propertyId } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <PropertyExtras locale={locale} propertyId={propertyId} />
    </main>
  );
}
