import { setRequestLocale } from "next-intl/server";
import { SecuritySettings } from "@/components/security-settings";
import { SettingsFrame } from "@/components/settings/settings-frame";

export default async function SecurityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <SettingsFrame locale={locale} current="security">
        <SecuritySettings locale={locale} />
      </SettingsFrame>
    </main>
  );
}
