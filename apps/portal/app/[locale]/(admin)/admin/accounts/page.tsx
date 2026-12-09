import { setRequestLocale } from "next-intl/server";
import { AccountsPage } from "@/components/admin/accounts-page";

/** «Cuentas y planes» (spec 027 US6, screen A7). */
export default async function AccountsRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AccountsPage locale={locale} />;
}
