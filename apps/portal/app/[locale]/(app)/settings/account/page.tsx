import { setRequestLocale } from "next-intl/server";
import { AccountSettings } from "@/components/account-settings";
import { AdminLinkCard } from "@/components/admin/admin-link-card";
import { AlertsCard } from "@/components/notifications/alerts-card";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <AccountSettings locale={locale} />
      <AdminLinkCard locale={locale} />
      <AlertsCard />
    </main>
  );
}
