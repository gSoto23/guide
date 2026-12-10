import { setRequestLocale } from "next-intl/server";
import { BookingsPanel } from "@/components/provider/bookings-panel";

/** A booking (spec 030 P6, FR-012): on its own on a phone, beside the lists from 1024 px. */
export default async function ProviderBookingPage({
  params,
}: {
  params: Promise<{ locale: string; bookingId: string }>;
}) {
  const { locale, bookingId } = await params;
  setRequestLocale(locale);
  return <BookingsPanel selectedId={bookingId} />;
}
