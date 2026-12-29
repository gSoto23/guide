import type { PropertyTab } from "./property-tabs";

/** Whole minutes left in a support access, rounded up, never below 0 (spec 046 FR-C31). */
export function minutesLeft(expiresAt: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 60_000));
}

/** A monthly price in USD from cents, without decimals when whole («USD 5», «USD 7,50»). */
export function usdPrice(locale: string, cents: number): string {
  const amount = new Intl.NumberFormat(locale, {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
  return `USD\u00a0${amount}`;
}

/** A house's pages support may open (spec 046 FR-C32, FR-C34; the route table). */
const HOUSE_PAGES =
  /^\/properties\/[0-9a-f-]{36}(\/details|\/extras|\/guide(\/(locked-fields|preview|translations|versions|sections\/[0-9a-f-]{36}))?)?$/;

/**
 * Whether a host page is open in support mode: the houses, a house's data, guide and extras, the
 * blank form for a new house, and the extras catalog. Everything else shows the not-found state.
 */
export function supportPathOpen(pathname: string): boolean {
  const path = (pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/").replace(/\/$/, "") || "/";
  return (
    path === "/properties" ||
    path === "/properties/new/blank" ||
    path === "/extras/catalog" ||
    path === "/extras/catalog/new" ||
    path === "/extras/catalog/edit" ||
    HOUSE_PAGES.test(path)
  );
}

/** The house tabs support sees: no stays, sharing or settings (FR-C34). */
export const SUPPORT_TABS: readonly PropertyTab[] = ["summary", "guide", "preview", "extras"];

/**
 * «Agregar propiedad» (spec 047 FR-B03): the start options, or the blank form in a support access,
 * where the start options page is closed.
 */
export function addPropertyHref(locale: string, role: string): string {
  return role === "support" ? `/${locale}/properties/new/blank` : `/${locale}/properties/new`;
}
