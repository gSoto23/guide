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

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ to?: string }>;
}) {
  const { locale } = await params;
  const { to } = await searchParams;
  setRequestLocale(locale);
  return (
    <main>
      {/* Spec 039 «Usuarios»: the invitation email's link, `?to=admin`, comes back to the admin. */}
      <SignInForm locale={locale} toAdmin={to === "admin"} />
      <ConsentLine locale={locale} />
    </main>
  );
}
