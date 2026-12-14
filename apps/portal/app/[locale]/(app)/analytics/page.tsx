import { setRequestLocale } from "next-intl/server";
import { AnalyticsView } from "@/components/analytics/analytics-view";

/** «Analítica» (spec 032c US1; screen H13): every house or one, over 7, 30 or 90 days. */
export default async function AnalyticsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <AnalyticsView locale={locale} />
    </main>
  );
}
