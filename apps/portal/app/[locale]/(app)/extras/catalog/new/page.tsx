import { setRequestLocale } from "next-intl/server";
import { ExtraPage } from "@/components/extras/extra-page";

/** A new extra (spec 039, drawings 20 and 22). */
export default async function NewExtraPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <ExtraPage locale={locale} mode="new" />
    </main>
  );
}
