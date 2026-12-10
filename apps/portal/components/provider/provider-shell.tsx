"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { bag, chart, Icon, qr } from "@guidesk/ui";
import { NavLink } from "../shell/nav-link";
import { BusinessSwitcher } from "./business-switcher";
import { providerDestinations, type ProviderDestinationId } from "./destinations";
import { useProvider } from "./provider-context";
import { QueueBanner } from "./queue-banner";
import { QueueProvider } from "./queue-context";

const ICONS: Record<ProviderDestinationId, ReactNode> = {
  validate: <Icon data={qr} size={22} />,
  purchases: <Icon data={bag} size={22} />,
  statement: <Icon data={chart} size={22} />,
};

/**
 * The provider panel's frame (spec 029 FR-001, FR-007, FR-045; UI plan §4.1): the business in the
 * top bar and Validar · Compras · Estado (the Dueño's only) in a bottom tab bar under 1024 px, in
 * a 15rem rail from there. A business out of the network or warned says so above every page, and so do the purchases
 * waiting on the phone (US4).
 */
export function ProviderShell({ children }: { children: ReactNode }) {
  const t = useTranslations("provider");
  const { locale, business } = useProvider();
  const href = (path: string) => `/${locale}${path}`;
  const links = (className: string) =>
    providerDestinations(business.role).map((destination) => (
      <li key={destination.id}>
        <NavLink
          area="provider"
          id={destination.id}
          href={href(destination.path)}
          className={className}
        >
          {ICONS[destination.id]}
          <span>{t(`shell.tabs.${destination.id}`)}</span>
        </NavLink>
      </li>
    ));
  return (
    <QueueProvider>
      <div className="app-shell provider-shell">
        <header className="app-header">
          <div className="app-header-top">
            <BusinessSwitcher />
          </div>
          <nav aria-label={t("shell.nav")} className="side-nav">
            <ul>{links("side-item")}</ul>
          </nav>
        </header>
        <nav aria-label={t("shell.nav")} className="bottom-bar provider-bottom-bar">
          <ul>{links("bottom-item")}</ul>
        </nav>
        <main className="app-content provider-content">
          {business.status === "out" ? (
            <div className="alert alert-warning provider-status">
              <strong>{t("gate.outTitle")}</strong> {t("gate.outBody")}
            </div>
          ) : null}
          {business.status === "warned" ? (
            <div className="alert alert-warning provider-status">
              <strong>{t("gate.warnedTitle")}</strong> {t("gate.warnedBody")}
            </div>
          ) : null}
          <QueueBanner />
          {children}
        </main>
      </div>
    </QueueProvider>
  );
}
