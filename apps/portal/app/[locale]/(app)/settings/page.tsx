import { setRequestLocale } from "next-intl/server";
import { SettingsIndex } from "@/components/settings/settings-index";

/** «Ajustes» (spec 036a US3): the list of sections, each on its own page. */
export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SettingsIndex locale={locale} />;
}
