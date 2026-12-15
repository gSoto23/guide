import { setRequestLocale } from "next-intl/server";
import { AccountSettings } from "@/components/account-settings";
import { AdminLinkCard } from "@/components/admin/admin-link-card";
import { AlertsCard } from "@/components/notifications/alerts-card";
import { ProviderLinkCard } from "@/components/provider/provider-link-card";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { WorkspaceSettings } from "@/components/workspace-settings";

/** «Cuenta»: the person's account, then «Espacio de trabajo» (spec 032c FR-015). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <SettingsFrame locale={locale} current="account">
        <AccountSettings locale={locale} />
        <WorkspaceSettings locale={locale} />
        <AdminLinkCard locale={locale} />
        <ProviderLinkCard locale={locale} />
        <AlertsCard />
      </SettingsFrame>
    </main>
  );
}
