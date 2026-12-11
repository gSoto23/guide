import { setRequestLocale } from "next-intl/server";
import { EarningsView } from "@/components/earnings/earnings-view";

/** «Ganancias» (spec 031 US3; screen H12): owners and admins only. */
export default async function EarningsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <EarningsView locale={locale} />
    </main>
  );
}
