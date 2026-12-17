/**
 * Links the guide builds on the server (spec 026, FR-005, FR-013, research R7). Each takes only
 * what it needs: never a code, a stay token or a session id.
 */
export interface Pin {
  latitude: number;
  longitude: number;
}

const coords = (pin: Pin): string => `${pin.latitude}%2C${pin.longitude}`;

/** Google Maps at the pin, or searching the printed address. */
export function googleMapsUrl(target: Pin | string): string {
  const query = typeof target === "string" ? encodeURIComponent(target) : coords(target);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/** Waze navigating to the pin, or searching the printed address. */
export function wazeUrl(target: Pin | string): string {
  return typeof target === "string"
    ? `https://waze.com/ul?q=${encodeURIComponent(target)}&navigate=yes`
    : `https://waze.com/ul?ll=${coords(target)}&navigate=yes`;
}

/** Uber with the pin as the drop-off and Uber's own pickup choice (shown only with a pin). */
export function uberUrl(pin: Pin, placeName: string): string {
  const drop = JSON.stringify({
    latitude: pin.latitude,
    longitude: pin.longitude,
    addressLine1: placeName,
  });
  return `https://m.uber.com/looking?pickup=my_location&drop[0]=${encodeURIComponent(drop)}`;
}

/**
 * The map apps' links to a place, a house or a business (spec 038 FR-001, FR-002): its pin when it
 * has one, else a search for its printed address, without Uber, which needs a pin.
 */
export function mapLinks(
  pin: Pin | null,
  address: string | null,
  name: string,
): { googleUrl: string; wazeUrl: string; uberUrl: string | null } | null {
  const target = pin ?? address;
  if (!target) return null;
  return {
    googleUrl: googleMapsUrl(target),
    wazeUrl: wazeUrl(target),
    uberUrl: pin ? uberUrl(pin, name) : null,
  };
}

/** A WhatsApp chat with this number (digits with country code) and a prefilled message. */
export function whatsAppUrl(digits: string, text: string): string {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A new email with this subject and body. */
export function mailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * The straight-line (haversine) distance in kilometres, rounded as the guide prints it (research
 * R17): one decimal under 10 km, whole kilometres above. The guide always labels it as straight
 * line (FR-015).
 */
export function straightLineKm(from: Pin, to: Pin): number {
  const km = distanceMeters(from, to) / 1000;
  return km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
}

/** The straight-line (haversine) distance in metres, on a sphere of radius 6,371 km. */
export function distanceMeters(from: Pin, to: Pin): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(to.latitude - from.latitude);
  const dLng = rad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(a)));
}
