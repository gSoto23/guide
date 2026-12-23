import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth-shell";
import { AreaMessages } from "@/components/area-messages";

/** The business sign-in: the same brand layout, with text written for businesses (FR-022). */
export default async function ProviderAuthLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return (
    <AreaMessages area="providerAuth">
      <AuthShell locale={locale} tagline={t("providerTagline")}>
        {children}
      </AuthShell>
    </AreaMessages>
  );
}
