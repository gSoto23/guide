import type { OfferVersion } from "@guidesk/contracts";
import { businessPaysBp, offerRuleViolations, parsePercentToBp } from "@guidesk/domain";

/** What staff type in the offer editor (spec 027 US3). Percentages stay text until saved. */
export interface OfferFormState {
  guestDiscount: string;
  guideskCommission: string;
  hostCommission: string;
  conditionEs: string;
  conditionEn: string;
  startsLater: boolean;
  /** A `datetime-local` value, read as Costa Rica time (`costaRicaInstant`). */
  startsAt: string;
}

export type OfferField =
  | "guestDiscountBp"
  | "guideskCommissionBp"
  | "hostCommissionBp"
  | "commissions"
  | "conditionEs"
  | "validFrom";

export type OfferErrors = Partial<Record<OfferField, string[]>>;

const PERCENT_FIELDS = [
  ["guestDiscount", "guestDiscountBp"],
  ["guideskCommission", "guideskCommissionBp"],
  ["hostCommission", "hostCommissionBp"],
] as const;

/** Basis points as the editor shows them: «5,5» in Spanish, "5.5" in English. */
function bpToInput(bp: number, locale: string): string {
  const text = String(bp / 100);
  return locale === "es" ? text.replace(".", ",") : text;
}

/** The editor, starting from the current offer or empty. */
export function offerForm(current: OfferVersion | null, locale: string): OfferFormState {
  return {
    guestDiscount: current ? bpToInput(current.guestDiscountBp, locale) : "",
    guideskCommission: current ? bpToInput(current.guideskCommissionBp, locale) : "",
    hostCommission: current ? bpToInput(current.hostCommissionBp, locale) : "",
    conditionEs: current?.conditionEs ?? "",
    conditionEn: current?.conditionEn ?? "",
    startsLater: false,
    startsAt: "",
  };
}

/** The three percentages in basis points; null where the text is not a valid percentage. */
function offerRates(form: OfferFormState) {
  return {
    guestDiscountBp: parsePercentToBp(form.guestDiscount),
    guideskCommissionBp: parsePercentToBp(form.guideskCommission),
    hostCommissionBp: parsePercentToBp(form.hostCommission),
  };
}

/** «El comercio paga», live: the two commissions together, or null until both are valid. */
export function formBusinessPaysBp(form: OfferFormState): number | null {
  const rates = offerRates(form);
  if (rates.guideskCommissionBp === null || rates.hostCommissionBp === null) return null;
  return businessPaysBp({
    guideskCommissionBp: rates.guideskCommissionBp,
    hostCommissionBp: rates.hostCommissionBp,
  });
}

/**
 * A `datetime-local` value read as Costa Rica time, whatever the browser's zone: staff schedule
 * offers in the zone the businesses work in (UTC−6 all year, no daylight saving).
 */
export function costaRicaInstant(local: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?$/.exec(local);
  if (!match) return null;
  const instant = new Date(`${match[1]}${match[2] ?? ":00"}-06:00`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** Every rule the form breaks, under the field that shows it (FR-023), as the API names them. */
export function offerFormErrors(form: OfferFormState, now: Date = new Date()): OfferErrors {
  const errors: OfferErrors = {};
  const add = (field: OfferField, rule: string) => (errors[field] ??= []).push(rule);
  const rates = offerRates(form);
  for (const [key, field] of PERCENT_FIELDS) {
    if (rates[field] !== null) continue;
    // A negative number names the rule it breaks rather than the format (US3 scenario 3).
    const negative = parsePercentToBp(form[key].trim().replace(/^-/, "")) !== null;
    if (!form[key].trim().startsWith("-") || !negative) add(field, "format");
    else add(field, field === "guestDiscountBp" ? "discount_min" : "commission_min");
  }
  if (
    rates.guestDiscountBp !== null &&
    rates.guideskCommissionBp !== null &&
    rates.hostCommissionBp !== null
  ) {
    const valid = {
      guestDiscountBp: rates.guestDiscountBp,
      guideskCommissionBp: rates.guideskCommissionBp,
      hostCommissionBp: rates.hostCommissionBp,
    };
    for (const rule of offerRuleViolations(valid)) {
      if (rule === "discount_min" || rule === "discount_max") add("guestDiscountBp", rule);
      else if (rule === "commissions_sum_min" || rule === "commissions_sum_max") {
        add("commissions", rule);
      }
    }
  }
  if (form.conditionEs.trim() === "") add("conditionEs", "required");
  if (form.startsLater) {
    const start = costaRicaInstant(form.startsAt);
    if (!start) add("validFrom", "required");
    else if (start.getTime() <= now.getTime()) add("validFrom", "in_past");
  }
  return errors;
}

/** The body of `POST …/offers`, or null while `offerFormErrors` finds something. */
export function offerBody(form: OfferFormState, latestOfferId: string | null) {
  const { guestDiscountBp, guideskCommissionBp, hostCommissionBp } = offerRates(form);
  const start = form.startsLater ? costaRicaInstant(form.startsAt) : null;
  if (guestDiscountBp === null || guideskCommissionBp === null || hostCommissionBp === null) {
    return null;
  }
  if (form.startsLater && !start) return null;
  return {
    guestDiscountBp,
    guideskCommissionBp,
    hostCommissionBp,
    conditionEs: form.conditionEs.trim(),
    conditionEn: form.conditionEn.trim() === "" ? null : form.conditionEn.trim(),
    ...(start ? { validFrom: start.toISOString() } : {}),
    latestOfferId,
  };
}
