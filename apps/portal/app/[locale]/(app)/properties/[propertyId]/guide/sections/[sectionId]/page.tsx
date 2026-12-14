import { setRequestLocale } from "next-intl/server";
import { GuideBuilder } from "@/components/guide/builder/guide-builder";

/** The guide builder with one block open (spec 032b US1): its own page on a phone. */
export default async function GuideSectionPage({
  params,
}: {
  params: Promise<{ locale: string; propertyId: string; sectionId: string }>;
}) {
  const { locale, propertyId, sectionId } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <GuideBuilder locale={locale} propertyId={propertyId} sectionId={sectionId} />
    </main>
  );
}
