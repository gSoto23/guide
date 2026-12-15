import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HouseDataForm } from "@/components/properties/house-data-form";
import { mapsKeyOf } from "@/lib/google-maps";

/**
 * «Editar datos de la casa» (spec 026 US2, H5) under the property tabs, with no back link to a
 * sibling tab (spec 035 FR-016). At the standard width, so each part's title sits beside its
 * fields from 1024 px (spec 036a FR-021). The CSP picker variant and `geolocation=(self)` apply on
 * this route only (research R10). The Maps key is public by design and restricted to the stage's
 * domains in Google Cloud.
 */
export default async function HouseDetailsPage({
  params,
}: {
  params: Promise<{ locale: string; propertyId: string }>;
}) {
  const { locale, propertyId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("properties.house");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <main>
      <h1>{t("title")}</h1>
      <HouseDataForm
        locale={locale}
        propertyId={propertyId}
        mapsKey={mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)}
        nonce={nonce}
      />
    </main>
  );
}
