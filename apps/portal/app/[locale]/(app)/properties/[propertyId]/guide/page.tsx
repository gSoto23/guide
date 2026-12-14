import { setRequestLocale } from "next-intl/server";
import { GuideBuilder } from "@/components/guide/builder/guide-builder";

/** The guide builder (spec 032b US1, screen H6): the block list, and the first block on desktop. */
export default async function GuidePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; propertyId: string }>;
  searchParams: Promise<{ restored?: string }>;
}) {
  const { locale, propertyId } = await params;
  const { restored } = await searchParams;
  setRequestLocale(locale);
  const restoredVersion = restored && /^[1-9]\d{0,5}$/.test(restored) ? Number(restored) : null;
  return (
    <main>
      <GuideBuilder locale={locale} propertyId={propertyId} restoredVersion={restoredVersion} />
    </main>
  );
}
