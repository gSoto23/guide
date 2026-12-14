import { setRequestLocale } from "next-intl/server";
import { SettingsView } from "@/components/settings/settings-view";

/** «Ajustes» (spec 032c US2, H14): the Asistente, Plan and Equipo cards on one page. */
export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SettingsView locale={locale} />;
}
