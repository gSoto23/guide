import type { SouvenirView } from "@guidesk/contracts";

/** What staff type in the souvenir form (spec 027 US5). Numbers stay text until saved. */
export interface SouvenirFormState {
  shopId: string;
  name: string;
  points: string;
  costCrc: string;
  active: boolean;
  imageId: string | null;
  imageUrl: string | null;
}

export type SouvenirField = "shopId" | "name" | "points" | "costCrc" | "imageId";
export type SouvenirErrors = Partial<Record<SouvenirField, string[]>>;

export const POINTS_MAX = 100_000;
export const COST_MAX = 1_000_000;
const NAME_MAX = 80;

export function souvenirForm(souvenir: SouvenirView | null, shopId: string): SouvenirFormState {
  return {
    shopId: souvenir?.shop.id ?? shopId,
    name: souvenir?.name ?? "",
    points: souvenir ? String(souvenir.points) : "",
    costCrc: souvenir ? String(souvenir.costCrc) : "",
    active: souvenir?.active ?? true,
    imageId: souvenir?.imageId ?? null,
    imageUrl: souvenir?.imageUrl ?? null,
  };
}

/**
 * A whole number, spaces allowed as grouping («2 500»), or null. A dot or comma is refused: in
 * Spanish and English they mean opposite things, so «2.500» could be either.
 */
export function parseWhole(input: string): number | null {
  // JavaScript's \s also matches the no-break spaces Intl puts between groups.
  const digits = input.trim().replace(/\s/g, "");
  return /^\d{1,7}$/.test(digits) ? Number(digits) : null;
}

/** The rules the form breaks (FR-028 and scenario 5), by field. */
export function souvenirFormErrors(form: SouvenirFormState): SouvenirErrors {
  const errors: SouvenirErrors = {};
  if (form.shopId === "") errors.shopId = ["required"];
  const name = form.name.trim();
  if (name === "") errors.name = ["required"];
  else if ([...name].length > NAME_MAX) errors.name = ["too_long"];
  const points = parseWhole(form.points);
  if (points === null || points < 1 || points > POINTS_MAX) errors.points = ["points_range"];
  const cost = parseWhole(form.costCrc);
  if (cost === null || cost < 1 || cost > COST_MAX) errors.costCrc = ["cost_range"];
  return errors;
}

/** The body of `POST /souvenirs`, or of `PUT` with the revision; only when the form is valid. */
export function souvenirBody(form: SouvenirFormState) {
  return {
    shopId: form.shopId,
    name: form.name.trim(),
    points: parseWhole(form.points)!,
    costCrc: parseWhole(form.costCrc)!,
    active: form.active,
    imageId: form.imageId,
  };
}
