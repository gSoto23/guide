import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { ProviderGate } from "@/components/provider/provider-gate";
import { AreaMessages } from "@/components/area-messages";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "provider.signIn" });
  // The home-screen shortcut opens Validar in the browser, with no install (FR-006, Q13).
  return { title: t("brand"), manifest: "/provider.webmanifest" };
}

/** The provider panel (spec 029): business accesses only, behind the gate, inside its frame. */
export default async function ProviderLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AreaMessages area="provider">
      <ProviderGate locale={locale}>
        <ConfirmProvider>{children}</ConfirmProvider>
      </ProviderGate>
    </AreaMessages>
  );
}
