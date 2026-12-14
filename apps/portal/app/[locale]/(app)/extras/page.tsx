import { setRequestLocale } from "next-intl/server";
import { ExtrasScreen } from "@/components/extras/extras-screen";

/** Extras › Pedidos (spec 032a US5; screen H10). */
export default async function ExtrasPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <ExtrasScreen locale={locale} />
    </main>
  );
}
