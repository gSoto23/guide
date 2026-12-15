import { setRequestLocale } from "next-intl/server";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { SettingsSectionPage } from "@/components/settings/settings-section-page";

/** A section of «Ajustes» on its own page (spec 036a FR-017). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <SettingsFrame locale={locale} current="assistant">
        <SettingsSectionPage locale={locale} section="assistant" />
      </SettingsFrame>
    </main>
  );
}
