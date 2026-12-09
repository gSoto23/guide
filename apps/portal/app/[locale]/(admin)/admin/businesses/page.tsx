import { getTranslations, setRequestLocale } from "next-intl/server";

/** The detail side before a business is chosen (shown from 1024 px; the list is the page). */
export default async function BusinessesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "admin.businesses" });
  return <p className="master-detail-empty muted">{t("choose")}</p>;
}
