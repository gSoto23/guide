import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";

/** «Comercios y ofertas» (spec 027 US2, screen A2). */
export default async function BusinessesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "admin.businesses" });
  return (
    <main>
      <PageHeader title={t("title")} />
    </main>
  );
}
