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
  /** A `datetime-local` value, read in the browser's time zone. */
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
export function bpToInput(bp: number, locale: string): string {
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
export function offerRates(form: OfferFormState) {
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

/** Every rule the form breaks, under the field that shows it (FR-023), as the API names them. */
export function offerFormErrors(form: OfferFormState, now: Date = new Date()): OfferErrors {
  const errors: OfferErrors = {};
  const add = (field: OfferField, rule: string) => (errors[field] ??= []).push(rule);
  const rates = offerRates(form);
  for (const [, field] of PERCENT_FIELDS) {
    if (rates[field] === null) add(field, "format");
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
    const start = new Date(form.startsAt);
    if (form.startsAt === "" || Number.isNaN(start.getTime())) add("validFrom", "required");
    else if (start.getTime() <= now.getTime()) add("validFrom", "in_past");
  }
  return errors;
}

/** The body of `POST …/offers`; call it only when `offerFormErrors` is empty. */
export function offerBody(form: OfferFormState, currentOfferId: string | null) {
  const rates = offerRates(form);
  return {
    guestDiscountBp: rates.guestDiscountBp!,
    guideskCommissionBp: rates.guideskCommissionBp!,
    hostCommissionBp: rates.hostCommissionBp!,
    conditionEs: form.conditionEs.trim(),
    conditionEn: form.conditionEn.trim() === "" ? null : form.conditionEn.trim(),
    ...(form.startsLater ? { validFrom: new Date(form.startsAt).toISOString() } : {}),
    currentOfferId,
  };
}
