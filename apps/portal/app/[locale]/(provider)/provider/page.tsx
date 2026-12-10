import { setRequestLocale } from "next-intl/server";
import { CodeEntry } from "@/components/provider/code-entry";

export default async function ProviderValidatePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CodeEntry />;
}
