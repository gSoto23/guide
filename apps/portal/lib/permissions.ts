/**
 * The portal's Permissions-Policy (SEC-11): every feature off, passkeys on. The interview page
 * allows the microphone (feature 003 FR-037) and the pin picker pages allow geolocation (spec 026,
 * research R10).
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
 * next.config.ts sources of the pin picker pages: house data, «A mano», from a listing (spec 028
 * FR-008a), and a business's page in the admin portal (spec 027), which also matches
 * `/admin/businesses/new`. The same pages as `isPickerPath` (csp.ts).
 */
export const PICKER_ROUTES = [
  "/:locale/properties/:propertyId/details",
  "/:locale/properties/new/blank",
  "/:locale/properties/new/listing",
  "/:locale/admin/businesses/:businessId",
] as const;
