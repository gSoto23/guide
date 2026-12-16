import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConsentLine } from "@/components/consent-line";
import { SignInForm } from "@/components/sign-in-form";

/** Spec 036b FR-023: the tab says «Entrar · Guidesk». */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("documentTitle") };
}

export default async function SignInPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <SignInForm locale={locale} />
      <ConsentLine locale={locale} />
    </main>
  );
}
