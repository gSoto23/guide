/**
 * Money on a purchase (spec 029 FR-016 to FR-018, ADR-0012): whole colones, rates in basis points,
 * each amount rounded half up to the colón on its own.
 */
export const MAX_PURCHASE_TOTAL_CRC = 5_000_000;
const BASIS_POINTS = 10_000;

/** True for a purchase total the panel accepts: ₡1 to ₡5,000,000, whole colones. */
export function isPurchaseTotal(totalCrc: number): boolean {
  return Number.isSafeInteger(totalCrc) && totalCrc >= 1 && totalCrc <= MAX_PURCHASE_TOTAL_CRC;
}

function assertTotal(totalCrc: number): void {
  if (!isPurchaseTotal(totalCrc)) {
    throw new RangeError("A purchase total is a whole number of colones from 1 to 5,000,000");
  }
}

function assertRate(rateBp: number): void {
  if (!Number.isSafeInteger(rateBp) || rateBp < 0 || rateBp > BASIS_POINTS) {
    throw new RangeError("A rate is a whole number of basis points from 0 to 10,000");
  }
}

/**
 * `floor((total × rate + 5000) / 10000)`: the share of a total at a rate, rounded half up. The
 * database's generated commission columns use the same formula, so a line never disagrees with it.
 */
export function commissionCrc(totalCrc: number, rateBp: number): number {
  assertTotal(totalCrc);
  assertRate(rateBp);
  return Math.floor((totalCrc * rateBp + BASIS_POINTS / 2) / BASIS_POINTS);
}

/** What the business owes on one purchase: Guidesk's and the host's commission, each rounded. */
export function purchaseCommissionCrc(
  totalCrc: number,
  guideskCommissionBp: number,
  hostCommissionBp: number,
): number {
  return commissionCrc(totalCrc, guideskCommissionBp) + commissionCrc(totalCrc, hostCommissionBp);
}

/** The points a purchase gives the guest: 1 per ₡1 000 (FR-019). */
export function purchasePoints(totalCrc: number): number {
  return Math.floor(totalCrc / 1000);
}

/** What the guest pays after the business's discount (FR-017). */
export function guestPaysCrc(totalCrc: number, guestDiscountBp: number): number {
  return totalCrc - commissionCrc(totalCrc, guestDiscountBp);
}
