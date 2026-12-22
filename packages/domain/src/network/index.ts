/**
 * The commission network's rules for staff (spec 027): business categories and statuses, the
 * offer rules in basis points, and opening hours. Pure, so the API, the portal and the database
 * schema share them; the contracts keep their own copies, checked against these by
 * apps/api/test/unit/network-lists.test.ts.
 */
export const BUSINESS_CATEGORIES = ["food", "tours", "souvenirs"] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const BUSINESS_STATUSES = ["active", "warned", "out"] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const BUSINESS_ACCESS_ROLES = ["owner", "cashier"] as const;
export type BusinessAccessRole = (typeof BUSINESS_ACCESS_ROLES)[number];

/** Spec 029: an access is pending until its first sign-in; staff remove it without deleting it. */
export const BUSINESS_ACCESS_STATUSES = ["pending", "active", "removed"] as const;
export type BusinessAccessStatus = (typeof BUSINESS_ACCESS_STATUSES)[number];

/** Photos per business (spec edge cases). */
export const MAX_BUSINESS_PHOTOS = 6;
/** Bytes per uploaded photo before cleaning. */
export const MAX_NETWORK_IMAGE_BYTES = 10 * 1024 * 1024;
/** HEIC photos are converted to JPEG in the portal first (feature 003 R9). */
export const NETWORK_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/**
 * Staff uploads belong to no workspace, so their keys use a reserved scope (research R11): the
 * uploads bucket's lifecycle and scan, the file processor's key checks and every role's
 * permissions apply as they are. Workspace IDs are random (v4), so none is all zeros.
 */
export const NETWORK_SCOPE_ID = "00000000-0000-0000-0000-000000000000";

export function networkUploadKey(imageId: string): string {
  return `uploads/${NETWORK_SCOPE_ID}/${imageId}`;
}

export function networkMediaPrefix(imageId: string): string {
  return `media/${NETWORK_SCOPE_ID}/${imageId}/`;
}

/** The monthly AI-help actions per property until staff change it (OQ-44, FR-036). */
export const AI_HELP_CAP_DEFAULT = 30;
export const AI_HELP_CAP_MAX = 1000;

const TRANSITIONS: Record<BusinessStatus, readonly BusinessStatus[]> = {
  active: ["warned", "out"],
  warned: ["active", "out"],
  out: ["active"],
};

/** True when staff may move a business from one status to the other (FR-016). */
export function canChangeBusinessStatus(from: BusinessStatus, to: BusinessStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** A warning or a removal needs a reason; going back to active clears it. */
export function statusNeedsReason(to: BusinessStatus): boolean {
  return to !== "active";
}

export type MissingBusinessItem = "pin" | "offer" | "photo";

/** What keeps a business from being complete («Faltan datos», FR-020). */
export function missingBusinessData(input: {
  hasPin: boolean;
  hasCurrentOffer: boolean;
  readyPhotos: number;
}): MissingBusinessItem[] {
  const missing: MissingBusinessItem[] = [];
  if (!input.hasPin) missing.push("pin");
  if (!input.hasCurrentOffer) missing.push("offer");
  if (input.readyPhotos < 1) missing.push("photo");
  return missing;
}

// Offers --------------------------------------------------------------------------------------

/** 100 % in basis points. */
const BP_PER_WHOLE = 10_000;
/** The two commissions together may not pass 50 % (FR-023). */
const MAX_COMMISSIONS_BP = 5_000;

export interface OfferRates {
  guestDiscountBp: number;
  guideskCommissionBp: number;
  hostCommissionBp: number;
}

export type OfferRule =
  | "discount_min"
  | "discount_max"
  | "commission_min"
  | "commissions_sum_min"
  | "commissions_sum_max"
  | "whole_bp";

/** What the business pays: the Guidesk commission plus the host commission (FR-022). */
export function businessPaysBp(
  rates: Pick<OfferRates, "guideskCommissionBp" | "hostCommissionBp">,
) {
  return rates.guideskCommissionBp + rates.hostCommissionBp;
}

/** The rules an offer breaks; empty when it is valid (FR-023). */
export function offerRuleViolations(rates: OfferRates): OfferRule[] {
  const values = [rates.guestDiscountBp, rates.guideskCommissionBp, rates.hostCommissionBp];
  if (values.some((value) => !Number.isInteger(value))) return ["whole_bp"];
  const broken: OfferRule[] = [];
  if (rates.guestDiscountBp < 1) broken.push("discount_min");
  if (rates.guestDiscountBp > BP_PER_WHOLE) broken.push("discount_max");
  if (rates.guideskCommissionBp < 0 || rates.hostCommissionBp < 0) broken.push("commission_min");
  const sum = businessPaysBp(rates);
  if (sum < 1) broken.push("commissions_sum_min");
  if (sum > MAX_COMMISSIONS_BP) broken.push("commissions_sum_max");
  return broken;
}

/**
 * A percentage typed by staff («5,5», "2.25", «10») as basis points, or null when it is not a
 * number with at most two decimals.
 */
export function parsePercentToBp(input: string): number | null {
  const normalized = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Basis points as a percentage with the locale's decimal mark: «5,5 %» (es), "5.5%" (en). */
export function formatPercentBp(bp: number, locale: "es" | "en"): string {
  const value = new Intl.NumberFormat(locale === "es" ? "es-CR" : "en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(bp / 100);
  return locale === "es" ? `${value} %` : `${value}%`;
}

/**
 * Whole colones with the locale's grouping, always grouped: «₡2 500» (es), "₡2,500" (en). Zero is
 * «₡0», never «₡-0» (spec 039 review: a negated empty sum is −0).
 */
export function formatColones(crc: number, locale: "es" | "en"): string {
  const value = new Intl.NumberFormat(locale === "es" ? "es-CR" : "en-US", {
    maximumFractionDigits: 0,
    useGrouping: "always",
  }).format(crc === 0 ? 0 : crc);
  return `₡${value}`;
}

export interface OfferVersionTimes {
  id: string;
  validFrom: Date;
}

type OfferState = "current" | "scheduled" | "previous";

/**
 * Each version's state and end, from the start times alone: a version ends when the next one
 * starts (research R8). Versions come in any order; the result is newest first.
 */
export function offerTimeline<T extends OfferVersionTimes>(
  versions: readonly T[],
  now: Date = new Date(),
): (T & { validTo: Date | null; state: OfferState })[] {
  const sorted = [...versions].sort((a, b) => a.validFrom.getTime() - b.validFrom.getTime());
  const result = sorted.map((version, index) => {
    const next = sorted[index + 1];
    const validTo = next ? next.validFrom : null;
    let state: OfferState;
    if (version.validFrom.getTime() > now.getTime()) state = "scheduled";
    else if (validTo === null || validTo.getTime() > now.getTime()) state = "current";
    else state = "previous";
    return { ...version, validTo, state };
  });
  return result.reverse();
}

// Hours ---------------------------------------------------------------------------------------

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export interface HoursRange {
  open: string;
  close: string;
}
export type BusinessHours = Record<Weekday, HoursRange[]>;

export const MAX_RANGES_PER_DAY = 2;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function closedAllWeek(): BusinessHours {
  return { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };
}

function minutes(value: string): number {
  const [hours, mins] = value.split(":").map(Number);
  return (hours as number) * 60 + (mins as number);
}

/** A range as minutes from the day's start; one that ends after midnight runs past 1 440. */
function span(range: HoursRange): [number, number] {
  const open = minutes(range.open);
  let close = minutes(range.close);
  if (close <= open) close += 24 * 60;
  return [open, close];
}

type HoursProblem = "format" | "too_many" | "empty_range" | "overlap";

/** Problems per weekday; empty when the hours are valid (research R9). */
export function hoursProblems(hours: BusinessHours): Partial<Record<Weekday, HoursProblem>> {
  const problems: Partial<Record<Weekday, HoursProblem>> = {};
  for (const day of WEEKDAYS) {
    const ranges = hours[day];
    if (ranges.length > MAX_RANGES_PER_DAY) {
      problems[day] = "too_many";
      continue;
    }
    if (ranges.some((range) => !HHMM.test(range.open) || !HHMM.test(range.close))) {
      problems[day] = "format";
      continue;
    }
    if (ranges.some((range) => range.open === range.close)) {
      problems[day] = "empty_range";
      continue;
    }
    const spans = ranges.map(span).sort((a, b) => a[0] - b[0]);
    for (let index = 1; index < spans.length; index += 1) {
      if ((spans[index] as [number, number])[0] < (spans[index - 1] as [number, number])[1]) {
        problems[day] = "overlap";
      }
    }
  }
  return problems;
}

/** True when a range ends after midnight (shown as such, spec US2 scenario 4). */
export function endsAfterMidnight(range: HoursRange): boolean {
  return minutes(range.close) <= minutes(range.open);
}

// Links ---------------------------------------------------------------------------------------

const LINK_HOSTS = {
  instagram: ["instagram.com", "www.instagram.com"],
  tiktok: ["tiktok.com", "www.tiktok.com"],
} as const;

/** An `https` link to the named site (or any site for `website`), normalized; null otherwise. */
export function normalizeBusinessLink(
  kind: "instagram" | "tiktok" | "website",
  input: string,
): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (kind !== "website" && !(LINK_HOSTS[kind] as readonly string[]).includes(url.hostname)) {
    return null;
  }
  const text = url.toString();
  return text.length <= 300 ? text : null;
}
