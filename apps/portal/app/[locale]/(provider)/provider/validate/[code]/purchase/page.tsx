import { setRequestLocale } from "next-intl/server";
import { PurchasePage } from "@/components/provider/purchase-page";

/** «Registrar compra» (spec 029 P3); the only provider route with `geolocation=(self)`. */
export default async function ProviderPurchasePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; code: string }>;
  searchParams: Promise<{ v?: string | string[] }>;
}) {
  const [{ locale }, { v }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  return <PurchasePage validationId={typeof v === "string" ? v : undefined} />;
}
