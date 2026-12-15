import { setRequestLocale } from "next-intl/server";
import { SummaryView } from "@/components/admin/summary-view";

/** «Resumen» (spec 033 US1, screen A1): the admin portal's home. */
export default async function AdminHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SummaryView locale={locale} />;
}
