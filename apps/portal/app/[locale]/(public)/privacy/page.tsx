import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { LegalDocument } from "@/components/public/legal-document";
import { PublicShell } from "@/components/public/public-shell";
import { publicCatalog } from "@/lib/public/catalog";
import { publicMetadata } from "@/lib/public/metadata";
import { publicSettings } from "@/lib/public/settings";

/** The privacy policy (feature 014 US2, FR-006); a draft for the legal review (OQ-35). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return publicMetadata(locale, "/privacy");
}

/** Spec 036b FR-024: from the guide (`?from=guide`), the header has no host sign-up links. */
export default async function PrivacyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { locale } = await params;
  const { from } = await searchParams;
  setRequestLocale(locale);
  const catalog = publicCatalog(locale);
  const settings = publicSettings();
  return (
    <PublicShell
      locale={locale}
      page="/privacy"
      catalog={catalog}
      settings={settings}
      header={from === "guide" ? "plain" : "full"}
    >
      <LegalDocument
        locale={locale}
        title={catalog.privacy.title}
        intro={catalog.privacy.intro}
        sections={catalog.privacy.sections}
        updatedLabel={catalog.legal.updated}
        tocLabel={catalog.legal.toc}
        values={{ company: settings.companyName, email: settings.contactEmail ?? undefined }}
      />
    </PublicShell>
  );
}
