import { setRequestLocale } from "next-intl/server";
import { ValidationPage } from "@/components/provider/validation-page";

export default async function ProviderResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; code: string }>;
  searchParams: Promise<{ v?: string | string[] }>;
}) {
  const [{ locale, code }, { v }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  return (
    <ValidationPage
      code={decodeURIComponent(code)}
      validationId={typeof v === "string" ? v : undefined}
    />
  );
}
