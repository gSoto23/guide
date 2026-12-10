import { setRequestLocale } from "next-intl/server";
import { ProviderWelcome } from "@/components/provider/welcome";

export default async function ProviderWelcomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ProviderWelcome />;
}
