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
export type StatusFilter = "all" | BusinessStatus;

export const STATUS_FILTERS: readonly StatusFilter[] = ["all", "active", "warned", "out"];
export const CATEGORIES: readonly BusinessCategory[] = ["food", "tours", "souvenirs"];

/** Status pills by meaning (C3, UI plan §5.3): Avisado waits, Activo is done, Fuera is closed. */
export function statusBadgeClass(status: BusinessStatus): string {
  if (status === "active") return "badge badge-success";
  if (status === "warned") return "badge badge-waiting";
  return "badge badge-neutral";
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
 * Only zones of the business's kind count: a demo business gets demo zones, a real one real zones
 * (spec 031b research R2).
 */
export function zoneOfPin(
  zones: readonly AdminZone[],
  pin: Pin | null,
  demo = false,
): AdminZone | null {
  if (!pin) return null;
  const containing = zones
    .filter((zone) => zone.demo === demo)
    .map((zone) => ({ zone, meters: distanceMeters(zone.center, pin) }))
    .filter(({ zone, meters }) => meters <= zone.radiusKm * 1000)
    .sort((a, b) => a.meters - b.meters || a.zone.codePrefix.localeCompare(b.zone.codePrefix));
  return containing[0]?.zone ?? null;
}
