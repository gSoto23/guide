/** Points (plan §6, spec 028 FR-022): 1 point per ₡1,000 of a registered purchase, rounded down. */
export const POINTS_PER_COLONES = 1000;

export function pointsForPurchase(totalCrc: number): number {
  if (!Number.isSafeInteger(totalCrc) || totalCrc < 0) {
    throw new RangeError("A purchase total is a whole, non-negative number of colones");
  }
  return Math.floor(totalCrc / POINTS_PER_COLONES);
}
