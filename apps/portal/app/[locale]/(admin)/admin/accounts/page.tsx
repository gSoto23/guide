import { setRequestLocale } from "next-intl/server";
import { AccountsPage } from "@/components/admin/accounts-page";

type Query = Record<string, string | string[] | undefined>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * «Cuentas» (spec 027 US6, screen A7; spec 039 drawing 08). Resumen opens it on «Tarjeta falló»
 * (`?status=card_failed`) or on one account (`?account=<workspace id>`); the Admin guide view's
 * back link opens that account on one house's sheet (`&house=<property id>`, spec 047 FR-A02).
 */
export default async function AccountsRoute({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Query>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const status =
    query.status === "card_failed" || query.status === "at_cap" ? query.status : undefined;
  const account =
    typeof query.account === "string" && UUID.test(query.account) ? query.account : undefined;
  const house =
    account && typeof query.house === "string" && UUID.test(query.house) ? query.house : undefined;
  return (
    <AccountsPage
      locale={locale}
      initialStatus={status}
      initialAccount={account}
      initialHouse={house}
    />
  );
}
