import { setRequestLocale } from "next-intl/server";
import { PayoutsPage } from "@/components/admin/payouts-view";

/** «Pagos a hosts» (spec 031 US5, screen A6). */
export default async function PayoutsRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PayoutsPage locale={locale} />;
}
