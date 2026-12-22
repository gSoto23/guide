import type { ReactNode } from "react";
import {
  bag,
  calendar,
  chart,
  chat,
  gauge,
  house,
  Icon,
  layers,
  more,
  person,
  shield,
  sliders,
} from "@guidesk/ui";
import { AppHeader, type ShellIcons } from "@/components/app-header";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { PlanUsageBannerLoader } from "@/components/plan/plan-usage-banner-loader";
import { ImportProgressBanner } from "@/components/properties/import-progress-banner";
import { ShellFrame, WorkspaceGate } from "@/components/shell/workspace-gate";
import { MeProvider } from "@/lib/me-context";

/** The navigation icons, rendered here on the server (feature 015 research R3). */
const ICONS: ShellIcons = {
  home: <Icon data={gauge} size={22} />,
  properties: <Icon data={house} size={22} />,
  calendar: <Icon data={calendar} size={22} />,
  questions: <Icon data={chat} size={22} />,
  extras: <Icon data={bag} size={22} />,
  earnings: <Icon data={layers} size={22} />,
  analytics: <Icon data={chart} size={22} />,
  settings: <Icon data={sliders} size={22} />,
  more: <Icon data={more} size={22} />,
  account: <Icon data={person} size={22} />,
  security: <Icon data={shield} size={22} />,
};

/**
 * Signed-in screens share the user, the current workspace, and the shell (US4; feature 015 US1).
 * With no workspace, or when the account fails to load, the gate stands in for the page (spec 041).
 */
export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return (
    <MeProvider locale={locale}>
      <ConfirmProvider>
        <ShellFrame>
          <AppHeader locale={locale} icons={ICONS} />
          <div className="app-content">
            <ImportProgressBanner locale={locale} />
            <PlanUsageBannerLoader locale={locale} />
            <WorkspaceGate locale={locale}>{children}</WorkspaceGate>
          </div>
        </ShellFrame>
      </ConfirmProvider>
    </MeProvider>
  );
}
