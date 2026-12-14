import { setRequestLocale } from "next-intl/server";
import { HomeScreen } from "@/components/home/home-screen";

/** «Inicio» (spec 032a US1; screen H2): where a signed-in host lands. */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <HomeScreen locale={locale} />
    </main>
  );
}
