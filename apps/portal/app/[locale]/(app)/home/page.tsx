import { setRequestLocale } from "next-intl/server";
import { HomeScreen } from "@/components/home/home-screen";
import { ServerDrawn } from "@/lib/me-context";
import { serverHome } from "@/lib/server-read";

/** «Inicio» (spec 032a US1; screen H2): where a signed-in host lands. */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Spec 042 FR-006: drawn with the host's data; the browser loads it if this read gives up.
  const read = await serverHome(locale === "en" ? "en" : "es");
  return (
    <main className="page-wide">
      <ServerDrawn>
        <HomeScreen locale={locale} read={read} />
      </ServerDrawn>
    </main>
  );
}
