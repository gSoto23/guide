import { setRequestLocale } from "next-intl/server";
import { ExtrasHistory } from "@/components/extras/extras-history";

/** Extras › Historial (spec 039, drawings 19 and 21). */
export default async function ExtrasHistoryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <ExtrasHistory locale={locale} />
    </main>
  );
}
