import { setRequestLocale } from "next-intl/server";
import { CollectionsPage } from "@/components/admin/collections-view";

/** «Cobros a comercios» (spec 031 US2, screen A5); `?month=` opens a closed month («Resumen»). */
export default async function CollectionsRoute({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const { month } = await searchParams;
  setRequestLocale(locale);
  return (
    <CollectionsPage locale={locale} initialMonth={typeof month === "string" ? month : undefined} />
  );
}
