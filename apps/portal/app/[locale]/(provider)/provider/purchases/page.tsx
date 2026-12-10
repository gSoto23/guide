import { setRequestLocale } from "next-intl/server";
import { PurchasesPage } from "@/components/provider/purchases-page";

/** Compras (spec 029 P3, FR-022): today's purchases, what is still to register, and the totals. */
export default async function ProviderPurchasesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PurchasesPage />;
}
