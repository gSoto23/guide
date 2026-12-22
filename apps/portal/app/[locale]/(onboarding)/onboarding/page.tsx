import { getTranslations, setRequestLocale } from "next-intl/server";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";

/** The title renders with the frame, so only the questions wait for the account (spec 041 FR-008). */
export default async function OnboardingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "onboarding" });
  return (
    <main>
      <h1>{t("title")}</h1>
      <p className="muted onboarding-subtitle">{t("subtitle")}</p>
      <OnboardingForm locale={locale} />
    </main>
  );
}
