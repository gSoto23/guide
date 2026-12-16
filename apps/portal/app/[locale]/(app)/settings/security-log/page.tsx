import { setRequestLocale } from "next-intl/server";
import { SecurityLog } from "@/components/security-log";
import { SettingsFrame } from "@/components/settings/settings-frame";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <SettingsFrame locale={locale} current="security">
        <SecurityLog locale={locale} />
      </SettingsFrame>
    </main>
  );
}
