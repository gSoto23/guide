import { headers } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import { NewBusiness } from "@/components/admin/new-business";
import { mapsKeyOf } from "@/lib/google-maps";

/**
 * «Nuevo comercio» (spec 027 US2). A pin picker route: the CSP picker variant and
 * `geolocation=(self)` apply here (research R10, T033).
 */
export default async function NewBusinessPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <NewBusiness
      locale={locale}
      mapsKey={mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)}
      nonce={nonce}
    />
  );
}
