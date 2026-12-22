import type {
  AdminZone,
  BusinessDetail,
  BusinessInput,
  BusinessListItem,
  MissingBusinessItem,
  Pin,
} from "@guidesk/contracts";
import {
  closedAllWeek,
  distanceMeters,
  endsAfterMidnight,
  type BusinessHours,
  type HoursRange,
} from "@guidesk/domain";
import type { Problem } from "../api";

export type BusinessStatus = BusinessListItem["status"];
export type BusinessCategory = BusinessListItem["category"];

/**
 * How «Comercios» shows a business (spec 039, drawing 02): out of the network, warned, active with
 * a pin, an offer or a photo missing («Incompleto»), or active. Each business is in one chip.
 */
export type ListState = "active" | "warned" | "incomplete" | "out";
export type StatusFilter = "all" | ListState;

export const STATUS_FILTERS: readonly StatusFilter[] = [
  "all",
  "active",
  "warned",
  "incomplete",
  "out",
];
export const CATEGORIES: readonly BusinessCategory[] = ["food", "tours", "souvenirs"];

export function listStateOf(item: Pick<BusinessListItem, "status" | "missing">): ListState {
  if (item.status !== "active") return item.status;
  return item.missing.length > 0 ? "incomplete" : "active";
}

/**
 * Status pills by meaning (C3, UI plan §5.3): «Con aviso» waits, Activo is done, Fuera is closed,
 * and «Incompleto» is gray until its data is in.
 */
export function statusBadgeClass(status: ListState): string {
  if (status === "active") return "badge badge-success";
  if (status === "warned") return "badge badge-waiting";
  return "badge badge-neutral";
}

/** The chips' counts over the whole list, and the businesses one chip, zone and search keep. */
export function filterBusinesses(
  items: readonly BusinessListItem[],
  filter: { state: StatusFilter; zone: string; search: string },
): { counts: Record<StatusFilter, number>; shown: BusinessListItem[] } {
  const counts: Record<StatusFilter, number> = {
    all: 0,
    active: 0,
    warned: 0,
    incomplete: 0,
    out: 0,
  };
  const words = fold(filter.search).split(/\s+/).filter(Boolean);
  const shown: BusinessListItem[] = [];
  for (const item of items) {
    const state = listStateOf(item);
    counts.all += 1;
    counts[state] += 1;
    if (filter.state !== "all" && filter.state !== state) continue;
    if (filter.zone !== "" && (item.zone?.id ?? NO_ZONE) !== filter.zone) continue;
    const name = fold(item.name);
    if (!words.every((word) => name.includes(word))) continue;
    shown.push(item);
  }
  return { counts, shown };
}

/** The zone filter's value for businesses without a zone («Sin zona»). */
export const NO_ZONE = "none";

/** Lower case without accents, so «cafe» finds «Café». */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase();
}

/** The status actions a business offers, in the order the detail shows them (FR-016). */
export function statusActions(status: BusinessStatus): BusinessStatus[] {
  if (status === "active") return ["warned", "out"];
  if (status === "warned") return ["active", "out"];
  return ["active"];
}

export interface BusinessFormState {
  name: string;
  category: BusinessCategory;
  contractSignedOn: string;
  districtCode: string;
  line1: string;
  unit: string;
  postalCode: string;
  pin: Pin | null;
  hours: BusinessHours;
  instagram: string;
  tiktok: string;
  website: string;
  bookingEnabled: boolean;
  whatsapp: string;
  asksTime: boolean;
  asksParty: boolean;
}

export function emptyBusinessForm(): BusinessFormState {
  return {
    name: "",
    category: "food",
    contractSignedOn: "",
    districtCode: "",
    line1: "",
    unit: "",
    postalCode: "",
    pin: null,
    hours: closedAllWeek(),
    instagram: "",
    tiktok: "",
    website: "",
    bookingEnabled: false,
    whatsapp: "",
    asksTime: true,
    asksParty: true,
  };
}

export function formFromDetail(detail: BusinessDetail): BusinessFormState {
  return {
    name: detail.name,
    category: detail.category,
    contractSignedOn: detail.contractSignedOn ?? "",
    districtCode: detail.address?.districtCode ?? "",
    line1: detail.address?.line1 ?? "",
    unit: "",
    postalCode: detail.address?.postalCode ?? "",
    pin: detail.pin,
    hours: detail.hours,
    instagram: detail.links.instagram ?? "",
    tiktok: detail.links.tiktok ?? "",
    website: detail.links.website ?? "",
    bookingEnabled: detail.booking.enabled,
    whatsapp: detail.booking.whatsapp ? `+${detail.booking.whatsapp}` : "",
    asksTime: detail.booking.asksTime,
    asksParty: detail.booking.asksParty,
  };
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

/** The request body; an address without a distrito is no address. */
export function businessBody(form: BusinessFormState): BusinessInput {
  return {
    name: form.name.trim(),
    category: form.category,
    contractSignedOn: orNull(form.contractSignedOn),
    address: form.districtCode
      ? {
          districtCode: form.districtCode,
          line1: orNull(form.line1),
          postalCode: orNull(form.postalCode),
        }
      : null,
    pin: form.pin,
    hours: form.hours,
    links: {
      instagram: orNull(form.instagram),
      tiktok: orNull(form.tiktok),
      website: orNull(form.website),
    },
    booking: {
      enabled: form.bookingEnabled,
      whatsapp: orNull(form.whatsapp),
      asksTime: form.asksTime,
      asksParty: form.asksParty,
    },
  };
}

/** True when a range closes after midnight, so the editor says so. */
export function closesNextDay(range: HoursRange): boolean {
  return range.open !== range.close && endsAfterMidnight(range);
}

/** A day with one more range: 09:00–17:00 first, then 18:00–22:00. */
export function withRange(ranges: readonly HoursRange[]): HoursRange[] {
  return [
    ...ranges,
    ranges.length === 0 ? { open: "09:00", close: "17:00" } : { open: "18:00", close: "22:00" },
  ];
}

/**
 * Field errors from a problem: the API's field paths, plus `unknown_district`, which comes as its
 * own code and shows by the distrito.
 */
export function businessFieldErrors(problem: Problem | null): Record<string, string[]> | null {
  if (!problem) return null;
  if (problem.code === "validation_failed" && problem.fields) return problem.fields;
  return null;
}

/** «Faltan datos» items in a fixed order. */
export function missingLabels(missing: readonly MissingBusinessItem[]): MissingBusinessItem[] {
  return (["pin", "offer", "photo"] as const).filter((item) => missing.includes(item));
}

/**
 * Spec 028 FR-007: the zone a pin gives, as the database stores it on save (`zone_for_point`): the
 * nearest center among the circles that contain the pin, then the code prefix; null is «Sin zona».
 */
export function zoneOfPin(zones: readonly AdminZone[], pin: Pin | null): AdminZone | null {
  if (!pin) return null;
  const containing = zones
    .map((zone) => ({ zone, meters: distanceMeters(zone.center, pin) }))
    .filter(({ zone, meters }) => meters <= zone.radiusKm * 1000)
    .sort((a, b) => a.meters - b.meters || a.zone.codePrefix.localeCompare(b.zone.codePrefix));
  return containing[0]?.zone ?? null;
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

/**
 * The business page's newest statement (spec 039 drawing 03, FR-107), with `t` on
 * `admin.businesses`: «Noviembre: ₡25 440, pagado el 8 dic». When souvenirs outweigh the commission
 * the total is below zero and Guidesk owes the business, as Cobros says: «Noviembre: Guidesk le paga
 * ₡9 500», and once settled «Noviembre: Guidesk le pagó ₡9 500 el 8 dic».
 */
export function lastStatementLine(
  t: Translate,
  last: NonNullable<BusinessDetail["lastStatement"]>,
  format: { month: string; money: (crc: number) => string; day: (value: string) => string },
): string {
  const paidOn = last.status === "paid" ? last.paidOn : null;
  if (last.totalCrc < 0) {
    const total = format.money(-last.totalCrc);
    return paidOn
      ? t("month.lastGuideskPaid", { month: format.month, total, date: format.day(paidOn) })
      : t("month.lastGuideskPays", { month: format.month, total });
  }
  return t("month.last", {
    month: format.month,
    total: format.money(last.totalCrc),
    state: paidOn
      ? t("month.paidOn", { date: format.day(paidOn) })
      : t(`month.statement.${last.status}`),
  });
}
