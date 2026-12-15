"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { bag, check, gift, house, Icon, layers, people } from "@guidesk/ui";
import type { AdminMe } from "@guidesk/contracts";
import { Avatar } from "../avatar";
import { InlineBrandLogo } from "../brand-logo";
import { NavLink } from "../shell/nav-link";
import { ADMIN_DESTINATIONS, type AdminDestinationId } from "./destinations";

const ICONS: Record<AdminDestinationId, ReactNode> = {
  businesses: <Icon data={bag} size={22} />,
  souvenirs: <Icon data={gift} size={22} />,
  collections: <Icon data={layers} size={22} />,
  payouts: <Icon data={check} size={22} />,
  accounts: <Icon data={people} size={22} />,
};

/**
 * The admin frame (spec 027 FR-006, UI plan §4.2): the host shell's sidebar and bottom bar with
 * the admin menu, the logo with a neutral «Admin» pill, «Equipo Guidesk · Admin Guidesk» at the
 * foot, a link back to the host portal, and no workspace switcher.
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
        </nav>
      </header>
      <nav aria-label={t("menu")} className="bottom-bar admin-bottom-bar">
        <ul>
          {ADMIN_DESTINATIONS.map((destination) => (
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
        </ul>
      </nav>
      <main className="app-content admin-content">{children}</main>
    </div>
  );
}
