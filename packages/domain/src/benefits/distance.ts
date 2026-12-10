/**
 * How far a business is from the house (spec 028 FR-011a, FR-011b, FR-013, research R11, R16). The
 * distance itself is `distanceMeters` from the maps helpers, shared with the health center's
 * distance (spec 026) and with `geo_distance_m` in the database.
 */

/**
 * The distances a guest can pick on Benefits, smallest first; the first is the default. The guest
 * API reads them with `guestBenefitsQuerySchema` from `@guidesk/contracts`, which lists the same values.
 */
export const BENEFITS_RADII_KM = [10, 25, 50, 100] as const;
export type BenefitsRadiusKm = (typeof BENEFITS_RADII_KM)[number];
/** The distance chip after `radius`, or null after the largest (only «Todo el país» is left). */
export function nextBenefitsRadius(radius: BenefitsRadiusKm): BenefitsRadiusKm | null {
  return BENEFITS_RADII_KM[BENEFITS_RADII_KM.indexOf(radius) + 1] ?? null;
}

export interface LatLngBox {
  minLatitude: number;
  maxLatitude: number;
  minLongitude: number;
  maxLongitude: number;
}

/**
 * A box a little larger than the circle of `radiusKm` around a pin (110 km a degree of latitude,
 * fewer per degree of longitude away from the equator), for an indexed filter before the exact
 * distance. Near the poles the longitude span is capped at the whole circle.
 */
export function boundingBox(
  center: { latitude: number; longitude: number },
  radiusKm: number,
): LatLngBox {
  const dLat = radiusKm / 110;
  const dLng = Math.min(
    180,
    radiusKm / (110 * Math.max(Math.cos((center.latitude * Math.PI) / 180), 0.01)),
  );
  return {
    minLatitude: center.latitude - dLat,
    maxLatitude: center.latitude + dLat,
    minLongitude: center.longitude - dLng,
    maxLongitude: center.longitude + dLng,
  };
}

/** «780 m» under 1 km (to the nearest 10 m), «2,4 km» above, with the locale's decimal mark. */
export function formatDistance(meters: number, locale: string): string {
  const rounded = Math.round(meters / 10) * 10;
  if (rounded < 1000) return `${rounded} m`;
  const km = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(meters / 1000);
  return `${km} km`;
}
