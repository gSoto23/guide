import type { StayBenefitCode } from "@guidesk/contracts";

type Missing = Extract<StayBenefitCode, { missing: string }>["missing"];

/** Adds whole days to a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** The days a host may extend a code to (FR-025): the day after checkout to checkout + 30. */
export function extensionRange(checkoutDate: string, maxExtension: string) {
  return { min: addDays(checkoutDate, 1), max: maxExtension };
}

/** Whether a date is a valid extension, as the API checks it. */
export function isExtensionInRange(day: string, checkoutDate: string, maxExtension: string) {
  const { min, max } = extensionRange(checkoutDate, maxExtension);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= min && day <= max;
}

/** Why a stay has no code, and whether «Editar datos de la casa» can help (FR-027). */
export function missingNotice(missing: Missing): { key: Missing; editHouse: boolean } {
  return { key: missing, editHouse: missing === "no_district" || missing === "no_zone" };
}
