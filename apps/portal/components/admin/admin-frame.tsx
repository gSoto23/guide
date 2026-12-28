"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { bag, check, gauge, gift, house, Icon, layers, more, people, shield } from "@guidesk/ui";
import type { AdminBadges, AdminMe } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { Avatar } from "../avatar";
import { InlineBrandLogo } from "../brand-logo";
import { MoreButton, NavLink } from "../shell/nav-link";
import { SideNavScroll } from "../shell/side-nav-scroll";
import { SignOutButton } from "../shell/sign-out-button";
import {
  ADMIN_DESTINATIONS,
  ADMIN_GROUPS,
  type AdminDestination,
  type AdminDestinationId,
} from "./destinations";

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

/** The destinations whose menu entry shows what waits there (spec 039, drawings 01 to 08). */
const BADGE_OF: Partial<Record<AdminDestinationId, keyof AdminBadges>> = {
  purchases: "purchases",
  collections: "collections",
  accounts: "accounts",
};

/** The menu's counts, read again on every page, so a review or a payment updates them. */
function useAdminBadges(): AdminBadges | null {
  const pathname = usePathname();
  const [badges, setBadges] = useState<AdminBadges | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<AdminBadges>("/api/v1/admin/badges", { signal: controller.signal }).then(
      (next) => {
        if (!controller.signal.aborted) setBadges(next);
      },
      // The counts are a hint: the pages themselves say what waits.
      () => undefined,
    );
    return () => controller.abort();
  }, [pathname]);
  return badges;
}

/** «7», read as «7 por atender». Nothing when nothing waits. */
function NavCount({ count }: { count: number | undefined }) {
  const t = useTranslations("admin.frame");
  if (!count || count <= 0) return null;
  return (
    <span className="nav-count admin-count">
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{t("waiting", { count })}</span>
    </span>
  );
}

/**
 * The admin frame (spec 027 FR-006, UI plan §4.2; spec 039 drawings 01 and 12): the host shell's
 * sidebar and bottom bar with the admin menu in its groups and the counts of what waits, the logo
 * with a neutral «Admin» pill, the link back to the host portal (only for an account with a
 * workspace, spec 045 FR-C02: without one it led back here) and the staff member at the foot, and no
 * workspace switcher. The phone bar shows three destinations and «Más» with the other four
 * (spec 033 FR-029), the link back and «Cerrar sesión».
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
  const badges = useAdminBadges();
  const href = (path: string) => `/${locale}${path}`;
  const countOf = (id: AdminDestinationId) => {
    const key = BADGE_OF[id];
    return key && badges ? badges[key] : undefined;
  };
  const sideLink = (destination: AdminDestination) => (
    <li key={destination.id}>
      <NavLink area="admin" id={destination.id} href={href(destination.path)} className="side-item">
        {ICONS[destination.id]}
        <span>{t(`nav.${destination.id}`)}</span>
        <NavCount count={countOf(destination.id)} />
      </NavLink>
    </li>
  );
  return (
    <div className="app-shell admin-shell">
      <header className="app-header">
        <div className="app-header-top">
          <Link href={href("/admin")} className="app-header-brand">
            <InlineBrandLogo alt={t("home")} height={26} />
            <span className="admin-pill">{t("pill")}</span>
          </Link>
        </div>
        <nav aria-label={t("menu")} className="side-nav">
          <ul>{ADMIN_DESTINATIONS.filter((item) => item.group === null).map(sideLink)}</ul>
          {ADMIN_GROUPS.map((group) => (
            <div key={group} className="side-group">
              <p className="side-group-title" id={`admin-group-${group}`}>
                {t(`groups.${group}`)}
              </p>
              <ul aria-labelledby={`admin-group-${group}`}>
                {ADMIN_DESTINATIONS.filter((item) => item.group === group).map(sideLink)}
              </ul>
            </div>
          ))}
          <div className="side-foot">
            {me.hasWorkspace ? (
              <Link href={href("/start")} className="side-item admin-back">
                <Icon data={house} size={20} />
                <span>{t("hostPortal")}</span>
              </Link>
            ) : null}
            <div className="side-account">
              <Avatar name={me.name} email={me.email} />
              <span>
                <span className="side-account-name truncate-name">{me.name || me.email}</span>
                <span className="side-account-hint">{t("team")}</span>
              </span>
            </div>
            <SignOutButton locale={locale} className="side-item more-item-button" />
          </div>
          <SideNavScroll />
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
                <NavCount count={countOf(destination.id)} />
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
                  <NavCount count={countOf(destination.id)} />
                </NavLink>
              </li>
            ))}
            {me.hasWorkspace ? (
              <li>
                <Link href={href("/start")} className="more-item admin-back">
                  <Icon data={house} size={22} />
                  <span>{t("hostPortal")}</span>
                </Link>
              </li>
            ) : null}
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
