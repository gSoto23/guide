import { setRequestLocale } from "next-intl/server";
import { ExtrasCatalog } from "@/components/extras/extras-catalog";

/** Extras › Catálogo por propiedad (spec 032a US5; screen H10). */
export default async function ExtrasCatalogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <ExtrasCatalog locale={locale} />
    </main>
  );
}
