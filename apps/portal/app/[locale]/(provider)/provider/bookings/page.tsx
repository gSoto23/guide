import { setRequestLocale } from "next-intl/server";
import { BookingsPanel } from "@/components/provider/bookings-panel";

/** Reservas (spec 030 P6, FR-010): the lists to answer, upcoming and past without a purchase. */
export default async function ProviderBookingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BookingsPanel />;
}
