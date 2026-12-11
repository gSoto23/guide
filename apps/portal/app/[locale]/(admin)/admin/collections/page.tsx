import { setRequestLocale } from "next-intl/server";
import { CollectionsPage } from "@/components/admin/collections-view";

/** «Cobros a comercios» (spec 031 US2, screen A5). */
export default async function CollectionsRoute({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CollectionsPage locale={locale} />;
}
