/** API paths of the provider panel (spec 029, contracts/provider-api.md). */
export const PROVIDER_ME_PATH = "/api/v1/provider/me";

export function businessPath(businessId: string, path = ""): string {
  return `/api/v1/provider/businesses/${encodeURIComponent(businessId)}${path}`;
}

/** Spec 030: the booking link of the WhatsApp message, resolved for a signed-in access. */
export function bookingLinkPath(token: string): string {
  return `/api/v1/provider/booking-links/${encodeURIComponent(token)}`;
}

/** Spec 030: a booking of the business, or one of its answers. */
export function bookingPath(businessId: string, bookingId: string, action = ""): string {
  return businessPath(
    businessId,
    `/bookings/${encodeURIComponent(bookingId)}${action ? `/${action}` : ""}`,
  );
}
