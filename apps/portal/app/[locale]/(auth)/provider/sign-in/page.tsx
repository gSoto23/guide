import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConsentLine } from "@/components/consent-line";
import { SignInForm } from "@/components/sign-in-form";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "provider.signIn" });
  return { title: t("brand") };
}

/** «Guidesk para comercios» (spec 029 P1, FR-002): an email code or Google, no passkey. */
export default async function ProviderSignInPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <SignInForm locale={locale} variant="provider" />
      <ConsentLine locale={locale} />
    </main>
  );
}
