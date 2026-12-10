import { setRequestLocale } from "next-intl/server";
import { BookingLinkPage } from "@/components/provider/booking-link-page";

/**
 * The WhatsApp message's `/r/{token}` lands here (spec 030 FR-011), after sign-in. The token is in
 * the address, so next.config.ts sends no Referer from it (`BOOKING_LINK_ROUTE`).
 */
export default async function ProviderBookingLinkPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  return <BookingLinkPage token={token} />;
}
