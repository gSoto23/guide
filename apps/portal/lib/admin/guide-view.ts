/** The guide languages the Admin guide view switches between. */
export type GuideViewLanguage = "es" | "en";

/**
 * The Admin guide view's address (spec 047 FR-A09), in a language when one is chosen. Kept apart
 * from the page's component, so «Cuentas» links to it without loading the guest page.
 */
export function staffGuideHref(
  locale: string,
  workspaceId: string,
  propertyId: string,
  lang?: GuideViewLanguage,
): string {
  const path = `/${locale}/admin/accounts/${workspaceId}/properties/${propertyId}/guide`;
  return lang ? `${path}?lang=${lang}` : path;
}

/** «Cuentas» with the account's panel open on this house's sheet (spec 047 FR-A09). */
export function accountHouseHref(locale: string, workspaceId: string, propertyId: string): string {
  const query = new URLSearchParams({ account: workspaceId, house: propertyId });
  return `/${locale}/admin/accounts?${query.toString()}`;
}
