import type { ReactNode } from "react";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { MeProvider } from "@/lib/me-context";
import { AreaMessages } from "@/components/area-messages";

/** Onboarding outside the portal's shell (spec 041 FR-001), with the signed-in user loaded once. */
export default async function OnboardingLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return (
    <AreaMessages area="onboarding">
      <MeProvider locale={locale}>
        <OnboardingShell locale={locale}>{children}</OnboardingShell>
      </MeProvider>
    </AreaMessages>
  );
}
