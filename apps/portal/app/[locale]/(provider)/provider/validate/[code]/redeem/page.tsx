import { setRequestLocale } from "next-intl/server";
import { RedeemPage } from "@/components/provider/redeem-page";

/** «Canjear puntos» (spec 029 P4) for the validation in `?v=`. */
export default async function ProviderRedeemPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; code: string }>;
  searchParams: Promise<{ v?: string | string[] }>;
}) {
  const [{ locale }, { v }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  return <RedeemPage validationId={typeof v === "string" ? v : undefined} />;
}
