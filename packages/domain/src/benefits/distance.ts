/**
 * How far a business is from the house (spec 028 FR-013, research R11). The distance itself is
 * `distanceMeters` from the maps helpers, shared with the health center's distance (spec 026).
 */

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
