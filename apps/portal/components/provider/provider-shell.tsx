"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { bag, calendar, chart, Icon, qr } from "@guidesk/ui";
import { Avatar } from "../avatar";
import { InlineBrandLogo } from "../brand-logo";
import { NavLink } from "../shell/nav-link";
import { SideNavScroll } from "../shell/side-nav-scroll";
import { BusinessSwitcher } from "./business-switcher";
import { providerDestinations, type ProviderDestinationId } from "./destinations";
import { useProvider } from "./provider-context";
import { ProviderAccountMenu, ProviderSignOut } from "./provider-sign-out";
import { QueueBanner } from "./queue-banner";
import { QueueProvider } from "./queue-context";

const ICONS: Record<ProviderDestinationId, ReactNode> = {
  validate: <Icon data={qr} size={22} />,
  purchases: <Icon data={bag} size={22} />,
  bookings: <Icon data={calendar} size={22} />,
  statement: <Icon data={chart} size={22} />,
};

/**
 * The provider panel's frame (spec 029 FR-001, FR-007, FR-045; UI plan §4.1; spec 039 mockups): the
 * business and the person's initials in the top bar and Validar · Compras · Reservas · Estado in a
 * bottom tab bar under 1024 px; from there a rail with the logo, the business, the places and the
 * person with their role and «Cerrar sesión» in a foot that stays in sight while the menu
 * scrolls; on a phone the person's initials open the same (spec 041 FR-017, FR-018). «Estado» is
 * the Dueño's only; «Reservas» shows when the business takes
 * bookings or still has some to see (spec 039 review), with the count still to answer (spec 030
 * FR-010). A business out of the network or
 * warned says so above every page, and so do the purchases
 * waiting on the phone (US4).
 */
export function ProviderShell({ children }: { children: ReactNode }) {
  const t = useTranslations("provider");
  const { locale, business, person } = useProvider();
  const href = (path: string) => `/${locale}${path}`;
  const links = (className: string) =>
    providerDestinations(business).map((destination) => (
      <li key={destination.id}>
        <NavLink
          area="provider"
          id={destination.id}
          href={href(destination.path)}
          className={className}
        >
          {ICONS[destination.id]}
          <span>{t(`shell.tabs.${destination.id}`)}</span>
          {destination.id === "bookings" ? (
            <ToAnswerCount count={business.bookingsToAnswer} />
          ) : null}
        </NavLink>
      </li>
    ));
  return (
    <QueueProvider>
      <div className="app-shell provider-shell">
        <header className="app-header">
          <div className="app-header-top">
            <Link href={href("/provider")} className="app-header-brand provider-brand">
              <InlineBrandLogo alt={t("shell.logo")} height={26} />
            </Link>
            <BusinessSwitcher />
            <ProviderAccountMenu />
          </div>
          <nav aria-label={t("shell.nav")} className="side-nav">
            <ul>{links("side-item")}</ul>
            <div className="side-foot">
              <div className="side-account provider-person">
                <Avatar name={person.name} email={person.email} size={40} />
                <span>
                  <span className="side-account-name truncate-name">
                    {person.name || person.email}
                  </span>
                  <span className="side-account-hint">{t(`shell.roles.${business.role}`)}</span>
                </span>
              </div>
              <ProviderSignOut className="side-item more-item-button" />
            </div>
            <SideNavScroll />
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

/** The «Reservas» tab's count of bookings to answer (spec 030 FR-010), read out in words. */
export function ToAnswerCount({ count }: { count: number }) {
  const t = useTranslations("provider.shell");
  if (count <= 0) return null;
  return (
    <span className="nav-count">
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{t("toAnswer", { count })}</span>
    </span>
  );
}
