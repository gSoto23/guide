/**
 * The portal's Permissions-Policy (SEC-11): every feature off, passkeys on. The interview page
 * allows the microphone (feature 003 FR-037); the pin picker pages (spec 026, research R10) and
 * the provider panel's purchase page (spec 029 C18) allow geolocation.
 */
export function permissionsPolicy(
  allow: { microphone?: boolean; geolocation?: boolean } = {},
): string {
  const self = (on?: boolean) => (on ? "(self)" : "()");
  return (
    `camera=(), microphone=${self(allow.microphone)}, geolocation=${self(allow.geolocation)}, ` +
    "payment=(), usb=(), interest-cohort=(), " +
    "publickey-credentials-get=(self), publickey-credentials-create=(self)"
  );
}

/**
 * next.config.ts sources of the pin picker pages: house data, «A mano» (spec 028 FR-008a), and a
 * business's page in the admin portal (spec 027), which also matches
 * `/admin/businesses/new`. The same pages as `isPickerPath` (csp.ts).
 */
export const PICKER_ROUTES = [
  "/:locale/properties/:propertyId/details",
  "/:locale/properties/new/blank",
  "/:locale/admin/businesses/:businessId",
] as const;

/**
 * next.config.ts source of a validation's page, where its purchase is registered and needs the
 * phone's location (spec 029 C18). Spec 039 put the purchase form on the result page itself («Código
 * y compra, juntos»), so the result page is the one page of the panel with the location.
 */
export const PURCHASE_ROUTE = "/:locale/provider/validate/:code";

/**
 * next.config.ts source of the provider pages with a benefit code in the URL: the result,
 * «Registrar compra» and «Canjear puntos». They send no referrer (B-06); the guest's `/v/{code}`
 * link gets the same header on the proxy's redirect.
 */
export const CODE_ROUTES = "/:locale/provider/validate/:code/:step*";

/** Spec 030 (research D2): the panel page of the WhatsApp booking link, with its token in the URL. */
export const BOOKING_LINK_ROUTE = "/:locale/provider/bookings/link/:token";
