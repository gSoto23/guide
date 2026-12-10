import { headers } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import { ListingFlow } from "@/components/properties/listing-flow";
import { mapsKeyOf } from "@/lib/google-maps";

/**
 * Paste a listing or add screenshots, review what was found, and confirm (US2, T062), with the pin
 * picker in the last step (spec 028 FR-008a).
 */
export default async function ListingPropertyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <ListingFlow
        locale={locale}
        mapsKey={mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)}
        nonce={(await headers()).get("x-nonce") ?? undefined}
      />
    </main>
  );
}
