import { setRequestLocale } from "next-intl/server";
import { StatementHistory } from "@/components/provider/statement-view";

/** «Meses anteriores» (spec 029 P5, Q7): the Dueño's past months, and one of them in `?month=`. */
export default async function ProviderStatementHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const [{ locale }, { month }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const valid = typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  return <StatementHistory month={valid ? month : undefined} />;
}
