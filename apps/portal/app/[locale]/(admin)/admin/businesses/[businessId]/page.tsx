import { headers } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import { BusinessDetailView } from "@/components/admin/business-detail";
import { mapsKeyOf } from "@/lib/google-maps";

/** A business (spec 027 US2, screen A2). A pin picker route, for «Editar» (T033). */
export default async function BusinessPage({
  params,
}: {
  params: Promise<{ locale: string; businessId: string }>;
}) {
  const { locale, businessId } = await params;
  setRequestLocale(locale);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <BusinessDetailView
      key={businessId}
      locale={locale}
      businessId={businessId}
      mapsKey={mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)}
      nonce={nonce}
    />
  );
}
