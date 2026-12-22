import type { SouvenirShop, SouvenirView } from "@guidesk/contracts";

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

const POINTS_MAX = 100_000;
const COST_MAX = 1_000_000;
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

export interface SouvenirGroup {
  shop: SouvenirShop;
  items: SouvenirView[];
  total: number;
  /** The shop left the network: its souvenirs stay listed, and no new one goes to it. */
  out: boolean;
  /** «Agregar a esta tienda»: only shops in the network take a new souvenir. */
  addable: boolean;
}

/**
 * «Souvenirs» by shop (spec 039, drawing 04), shops by name: every shop in the network, with or
 * without souvenirs, and the shops out of the network that still have some.
 */
export function souvenirGroups(
  items: readonly SouvenirView[],
  shops: readonly SouvenirShop[],
  locale: string,
): SouvenirGroup[] {
  const groups = new Map<string, SouvenirGroup>();
  for (const shop of shops) {
    groups.set(shop.id, { shop, items: [], total: 0, out: false, addable: true });
  }
  for (const item of items) {
    const group = groups.get(item.shop.id) ?? {
      shop: { id: item.shop.id, name: item.shop.name },
      items: [],
      total: 0,
      out: item.shop.status === "out",
      addable: false,
    };
    group.items.push(item);
    group.total += 1;
    groups.set(item.shop.id, group);
  }
  return [...groups.values()].sort((a, b) => a.shop.name.localeCompare(b.shop.name, locale));
}
