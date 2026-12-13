import { setRequestLocale } from "next-intl/server";
import { PropertySettings } from "@/components/properties/property-settings";

/** A house's «Ajustes» tab (spec 032a FR-020). */
export default async function PropertySettingsPage({
  params,
}: {
  params: Promise<{ locale: string; propertyId: string }>;
}) {
  const { locale, propertyId } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-narrow">
      <PropertySettings locale={locale} propertyId={propertyId} />
    </main>
  );
}
