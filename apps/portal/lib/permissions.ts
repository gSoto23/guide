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

/** next.config.ts sources of the two pin picker pages. */
export const PICKER_ROUTES = [
  "/:locale/properties/:propertyId/details",
  "/:locale/properties/new/blank",
] as const;
