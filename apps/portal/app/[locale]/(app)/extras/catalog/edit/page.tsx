import { setRequestLocale } from "next-intl/server";
import { ExtraPage } from "@/components/extras/extra-page";

/** An extra to edit, `?propertyId=` and `?extraId=` (spec 039, drawings 20 and 22). */
export default async function EditExtraPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <ExtraPage locale={locale} mode="edit" />
    </main>
  );
}
