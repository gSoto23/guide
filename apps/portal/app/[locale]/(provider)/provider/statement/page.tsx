import { setRequestLocale } from "next-intl/server";
import { StatementPage } from "@/components/provider/statement-view";

/** Estado de cuenta (spec 029 P5): the running month. */
export default async function ProviderStatementPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StatementPage />;
}
