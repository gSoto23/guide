import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { InlineBrandLogo } from "./brand-logo";
import { DESTINATIONS, type Destination, type DestinationId } from "./shell/destinations";
import { ExtrasCount } from "./shell/extras-count";
import { ManagersOnly, MoreButton, NavLink, PageLink } from "./shell/nav-link";
import { ShellAccountLink, ShellSwitcher } from "./shell/shell-account";
import { SideNavScroll } from "./shell/side-nav-scroll";
import { SignOutButton } from "./shell/sign-out-button";

export type ShellIcons = Record<DestinationId | "more" | "account" | "security", ReactNode>;

/** Wraps an owners-and-admins entry so the client hides it from invitados (spec 031 FR-024). */
function gated(destination: Destination, item: ReactNode): ReactNode {
  return destination.managersOnly ? <ManagersOnly key={destination.id}>{item}</ManagersOnly> : item;
}

/**
 * The menu of an account with no workspace (spec 041 FR-012): only its own pages, which work
 * without one. It shows in place of the full lists once the shell is marked `data-workspace="none"`.
 */
function OwnPages({
  locale,
  icons,
  itemClass,
  labels,
}: {
  locale: string;
  icons: ShellIcons;
  itemClass: string;
  labels: { account: string; security: string };
}) {
  return (
    <ul className="nav-own">
      <li>
        <PageLink href={`/${locale}/settings/account`} className={itemClass}>
          {icons.account}
          <span>{labels.account}</span>
        </PageLink>
      </li>
      <li>
        <PageLink href={`/${locale}/settings/security`} className={itemClass}>
          {icons.security}
          <span>{labels.security}</span>
        </PageLink>
      </li>
    </ul>
  );
}

/**
 * The signed-in shell's navigation (FR-022; feature 015 contract portal-shell): a top bar and a
 * bottom bar on phones and tablets, a sidebar from 1024 px. It renders on the server, so the logo
 * and every destination show before the account loads (feature 017 FR-020) and the lists add no
 * JavaScript; only the current-page marks, the More button, the workspace switcher, the account
 * link and the count of extras requests to approve (spec 039 review) are client islands. The logo is drawn inline, so it needs no request and is not an image
 * candidate for the page's Largest Contentful Paint.
 */
export async function AppHeader({ locale, icons }: { locale: string; icons: ShellIcons }) {
  const t = await getTranslations({ locale, namespace: "workspace" });
  const href = (path: string) => `/${locale}${path}`;
  const bar = DESTINATIONS.filter((destination) => destination.inBar);
  const more = DESTINATIONS.filter((destination) => !destination.inBar);
  const own = { account: t("nav.account"), security: t("nav.security") };
  return (
    <>
      <header className="app-header">
        <div className="app-header-top">
          <Link href={href("/start")} className="app-header-brand">
            <InlineBrandLogo alt={t("nav.logo")} height={26} />
          </Link>
          <ShellSwitcher />
        </div>
        <nav aria-label="Guidesk" className="side-nav">
          <OwnPages locale={locale} icons={icons} itemClass="side-item" labels={own} />
          <ul className="nav-full">
            {DESTINATIONS.map((destination) =>
              gated(
                destination,
                <li
                  key={destination.id}
                  data-destination={destination.id}
                  data-support-open={destination.supportOpen ? "" : undefined}
                >
                  <NavLink id={destination.id} href={href(destination.path)} className="side-item">
                    {icons[destination.id]}
                    <span>{t(`nav.${destination.id}`)}</span>
                    {destination.id === "extras" ? <ExtrasCount /> : null}
                  </NavLink>
                </li>,
              ),
            )}
          </ul>
          {/* Spec 041 FR-017: the account and «Cerrar sesión» stay in sight while the menu scrolls. */}
          <div className="side-foot">
            <ShellAccountLink href={href("/settings/account")} hint={t("nav.account")} />
            <SignOutButton locale={locale} className="side-item more-item-button" />
          </div>
          <SideNavScroll />
        </nav>
      </header>
      <nav aria-label="Guidesk" className="bottom-bar">
        <OwnPages locale={locale} icons={icons} itemClass="bottom-item" labels={own} />
        <ul className="nav-full">
          {bar.map((destination) => (
            <li
              key={destination.id}
              data-destination={destination.id}
              data-support-open={destination.supportOpen ? "" : undefined}
            >
              <NavLink id={destination.id} href={href(destination.path)} className="bottom-item">
                {icons[destination.id]}
                <span>{t(`nav.${destination.id}`)}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <MoreButton>
              {icons.more}
              <span>{t("nav.more")}</span>
            </MoreButton>
          </li>
        </ul>
        <div id="more-menu" popover="auto" className="more-menu">
          <ul>
            {more.map((destination) =>
              gated(
                destination,
                <li
                  key={destination.id}
                  data-destination={destination.id}
                  data-support-open={destination.supportOpen ? "" : undefined}
                >
                  <NavLink id={destination.id} href={href(destination.path)} className="more-item">
                    {icons[destination.id]}
                    <span>{t(`nav.${destination.id}`)}</span>
                    {destination.id === "extras" ? <ExtrasCount /> : null}
                  </NavLink>
                </li>,
              ),
            )}
            {/* Spec 035 FR-019: the account and sign-out, which the phone had five screens deep. */}
            <li>
              <NavLink id="account" href={href("/settings/account")} className="more-item">
                {icons.account}
                <span>{t("nav.account")}</span>
              </NavLink>
            </li>
            <li>
              <SignOutButton locale={locale} className="more-item more-item-button" />
            </li>
          </ul>
        </div>
      </nav>
    </>
  );
}
