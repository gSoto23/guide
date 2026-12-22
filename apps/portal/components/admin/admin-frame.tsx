"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { bag, check, gauge, gift, house, Icon, layers, more, people, shield } from "@guidesk/ui";
import type { AdminMe } from "@guidesk/contracts";
import { Avatar } from "../avatar";
import { InlineBrandLogo } from "../brand-logo";
import { MoreButton, NavLink } from "../shell/nav-link";
import { SignOutButton } from "../shell/sign-out-button";
import { ADMIN_DESTINATIONS, type AdminDestinationId } from "./destinations";

const ICONS: Record<AdminDestinationId, ReactNode> = {
  summary: <Icon data={gauge} size={22} />,
  businesses: <Icon data={bag} size={22} />,
  purchases: <Icon data={shield} size={22} />,
  souvenirs: <Icon data={gift} size={22} />,
  collections: <Icon data={layers} size={22} />,
  payouts: <Icon data={check} size={22} />,
  accounts: <Icon data={house} size={22} />,
  users: <Icon data={people} size={22} />,
};

/**
 * The admin frame (spec 027 FR-006, UI plan §4.2): the host shell's sidebar and bottom bar with
 * the admin menu, the logo with a neutral «Admin» pill, «Equipo Guidesk · Admin Guidesk» at the
 * foot, a link back to the host portal, and no workspace switcher. The phone bar shows three
 * destinations and «Más» with the other four (spec 033 FR-029).
 */
export function AdminFrame({
  locale,
  me,
  children,
}: {
  locale: string;
  me: AdminMe;
  children: ReactNode;
}) {
  const t = useTranslations("admin.frame");
  const href = (path: string) => `/${locale}${path}`;
  return (
    <div className="app-shell admin-shell">
      <header className="app-header">
        <div className="app-header-top">
          <Link href={href("/admin")} className="app-header-brand">
            <InlineBrandLogo alt={t("home")} height={26} />
            <span className="admin-pill">{t("pill")}</span>
          </Link>
          <Link href={href("/start")} className="admin-back">
            <Icon data={house} size={20} />
            <span>{t("hostPortal")}</span>
          </Link>
        </div>
        <nav aria-label={t("menu")} className="side-nav">
          <ul>
            {ADMIN_DESTINATIONS.map((destination) => (
              <li key={destination.id}>
                <NavLink
                  area="admin"
                  id={destination.id}
                  href={href(destination.path)}
                  className="side-item"
                >
                  {ICONS[destination.id]}
                  <span>{t(`nav.${destination.id}`)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="side-account">
            <Avatar name={me.name} email={me.email} />
            <span>
              <span className="side-account-name truncate-name">{me.name || me.email}</span>
              <span className="side-account-hint">{t("team")}</span>
            </span>
          </div>
          <SignOutButton locale={locale} className="side-item more-item-button" />
        </nav>
      </header>
      <nav aria-label={t("menu")} className="bottom-bar admin-bottom-bar">
        <ul>
          {ADMIN_DESTINATIONS.filter((destination) => destination.inBar).map((destination) => (
            <li key={destination.id}>
              <NavLink
                area="admin"
                id={destination.id}
                href={href(destination.path)}
                className="bottom-item"
              >
                {ICONS[destination.id]}
                <span>{t(`nav.${destination.id}`)}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <MoreButton area="admin">
              <Icon data={more} size={22} />
              <span>{t("nav.more")}</span>
            </MoreButton>
          </li>
        </ul>
        <div id="admin-more-menu" popover="auto" className="more-menu">
          <ul>
            {ADMIN_DESTINATIONS.filter((destination) => !destination.inBar).map((destination) => (
              <li key={destination.id}>
                <NavLink
                  area="admin"
                  id={destination.id}
                  href={href(destination.path)}
                  className="more-item"
                >
                  {ICONS[destination.id]}
                  <span>{t(`nav.${destination.id}`)}</span>
                </NavLink>
              </li>
            ))}
            {/* Spec 035 FR-019: staff sign out from the phone too. */}
            <li>
              <SignOutButton locale={locale} className="more-item more-item-button" />
            </li>
          </ul>
        </div>
      </nav>
      <main className="app-content admin-content">{children}</main>
    </div>
  );
}
