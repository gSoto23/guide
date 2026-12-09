/**
 * How the guide and messages print a property's address (spec 026, FR-004, research R12).
 *
 * A Costa Rica house with a distrito prints in the local order, «otras señas; distrito, cantón,
 * provincia, código postal». Its copy line is the same text on one line, in the order the
 * migration form asks for it. Any other house keeps the join used before spec 026 (line 1, unit,
 * city). The caller passes the distrito's name, so this module stays free of the address list.
 */
export interface AddressParts {
  addressLine1?: string | null;
  addressUnit?: string | null;
  /** The cantón for a Costa Rica house. */
  city?: string | null;
  /** The provincia for a Costa Rica house. */
  region?: string | null;
  postalCode?: string | null;
  districtCode?: string | null;
  /** From `findCrDistrict(districtCode)`, when the house has a distrito. */
  districtName?: string | null;
}

export interface PrintedAddress {
  /** For display, possibly on two lines (`\n`). */
  printed: string;
  /** One line, for Copiar. */
  copyLine: string;
}

function joined(parts: readonly (string | null | undefined)[]): string {
  return parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");
}

/** The printed address and the copy line, or null when the house has no address yet. */
export function printAddress(parts: AddressParts): PrintedAddress | null {
  if (parts.districtCode && parts.districtName) {
    const area = joined([parts.districtName, parts.city, parts.region, parts.postalCode]);
    const signs = joined([parts.addressLine1, parts.addressUnit]);
    if (!signs) return { printed: area, copyLine: area };
    return { printed: `${signs}\n${area}`, copyLine: `${signs}; ${area}` };
  }
  const line = joined([parts.addressLine1, parts.addressUnit, parts.city]);
  return line ? { printed: line, copyLine: line } : null;
}
