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
import { HistoryReload } from "@/components/shell/history-reload";
import { SupportBanner } from "@/components/shell/support-mode";
import { ShellFrame, WorkspaceGate } from "@/components/shell/workspace-gate";
import { MeProvider, ServerDrawn } from "@/lib/me-context";
import { serverMe } from "@/lib/server-read";
import { AreaMessages } from "@/components/area-messages";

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
  // Spec 042 FR-006: the account as the server reads it, so the shell needn't wait for the browser.
  const me = await serverMe();
  return (
    <AreaMessages area="host">
      <MeProvider locale={locale} initialMe={me}>
        <ConfirmProvider>
          <HistoryReload />
          <ShellFrame>
            <SupportBanner locale={locale} />
            <ServerDrawn>
              <AppHeader locale={locale} icons={ICONS} />
            </ServerDrawn>
            <div className="app-content">
              <ImportProgressBanner locale={locale} />
              <PlanUsageBannerLoader locale={locale} />
              <WorkspaceGate locale={locale}>{children}</WorkspaceGate>
            </div>
          </ShellFrame>
        </ConfirmProvider>
      </MeProvider>
    </AreaMessages>
  );
}
