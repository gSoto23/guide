import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth-shell";
import { AreaMessages } from "@/components/area-messages";

/** Sign-in, verify, and invitation share the brand layout with the host's side text. */
export default async function AuthLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return (
    <AreaMessages area="auth">
      <AuthShell locale={locale} tagline={t("tagline")}>
        {children}
      </AuthShell>
    </AreaMessages>
  );
}
