import type {
  AccountCharge,
  AccountDetail,
  AccountStatus,
  PlanChangeBody,
} from "@guidesk/contracts";

export type PlanId = AccountDetail["houses"][number]["plan"];
export const PLAN_IDS: readonly PlanId[] = ["free", "pro", "business"];
export type ExtraChoice = "pro" | "business" | "none";
export const EXTRA_CHOICES: readonly ExtraChoice[] = ["pro", "business", "none"];
/** Spec 034a FR-002: an account holds at most 2 active Free houses. */
const FREE_LIMIT = 2;

/** Status pills by meaning (C3, UI plan §5.3): danger, waiting, success. */
export function accountStatusClass(status: AccountStatus): string {
  if (status === "card_failed" || status === "no_card") return "badge badge-danger";
  if (status === "at_cap") return "badge badge-waiting";
  return "badge badge-success";
}

/** «Cuentas»' chips (spec 039 drawing 08): every account, an unpaid card, no replies left. */
export const ACCOUNT_FILTERS = [undefined, "card_failed", "at_cap"] as const;

/** The active houses per plan, the dearest first: «2 Business, 4 Pro» (spec 039 drawing 08). */
export function planMixLine(mix: Record<PlanId, number>, name: (plan: PlanId) => string): string {
  return (["business", "pro", "free"] as const)
    .filter((plan) => mix[plan] > 0)
    .map((plan) => `${mix[plan]} ${name(plan)}`)
    .join(", ");
}

/** True when the form holds something the account doesn't have yet (the note aside). */
export function planFormChanged(form: PlanFormState, account: AccountDetail): boolean {
  const saved = planForm(account);
  return (
    Object.entries(form.houses).some(([id, plan]) => saved.houses[id] !== plan) ||
    form.aiReplies.trim() !== saved.aiReplies ||
    form.proPrice.trim() !== saved.proPrice ||
    form.businessPrice.trim() !== saved.businessPrice ||
    form.extra !== saved.extra
  );
}

/** A month's charge (spec 034b FR-023): paid, failed, or neither yet. */
export function chargeStateClass(state: AccountCharge["state"]): string {
  if (state === "paid") return "badge badge-success";
  if (state === "declined" || state === "failed") return "badge badge-danger";
  return state === "waived" ? "badge badge-neutral" : "badge badge-waiting";
}

/** Staff act on an unpaid month only while nothing waits for the gateway's answer. */
export function chargeOpen(state: AccountCharge["state"]): boolean {
  return state === "scheduled" || state === "declined" || state === "failed";
}

/** The months staff can start charging in: a year from the earliest one, and the current choice. */
export function startMonths(earliest: string, current: string | null): string[] {
  const [year, month] = earliest.split("-").map(Number) as [number, number];
  const months = Array.from({ length: 12 }, (_, index) =>
    new Date(Date.UTC(year, month - 1 + index, 1)).toISOString().slice(0, 7),
  );
  return current === null || months.includes(current) ? months : [current, ...months];
}

/**
 * The plans form (spec 034a FR-015, FR-017): each house's plan, the custom reply cap, the two
 * volume prices in USD and the plan for extra houses, as text; a blank cap or price is the plans'
 * own value.
 */
export interface PlanFormState {
  houses: Record<string, PlanId>;
  aiReplies: string;
  proPrice: string;
  businessPrice: string;
  extra: ExtraChoice;
  note: string;
}

/** Cents as a USD amount to edit, for example "5" or "4.50"; blank for the list price. */
function priceText(cents: number | null): string {
  if (cents === null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function planForm(account: AccountDetail): PlanFormState {
  return {
    houses: Object.fromEntries(account.houses.map((house) => [house.id, house.plan])),
    aiReplies: account.custom.aiReplies === null ? "" : String(account.custom.aiReplies),
    proPrice: priceText(account.prices.proCents),
    businessPrice: priceText(account.prices.businessCents),
    extra: account.extraPropertyPlan ?? "none",
    note: "",
  };
}

/** A custom limit: blank is the plan's value (null), else a whole number from 1 to 1 000 000. */
export function parseLimit(text: string): number | null | "invalid" {
  const value = text.trim().replace(/\s/g, "");
  if (value === "") return null;
  if (!/^\d{1,7}$/.test(value)) return "invalid";
  const number = Number(value);
  return number >= 1 && number <= 1_000_000 ? number : "invalid";
}

/**
 * A volume price in USD as whole cents (spec 034a FR-017): blank is the list price (null), else
 * 0 to 1 000 with up to 2 decimals, a dot or a comma.
 */
export function parsePrice(text: string): number | null | "invalid" {
  const value = text.trim().replace(/\s/g, "").replace(",", ".");
  if (value === "") return null;
  const match = /^(\d{1,4})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return "invalid";
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= 100_000 ? cents : "invalid";
}

export type PlanFormErrors = Partial<
  Record<"houses" | "aiReplies" | "proPrice" | "businessPrice" | "note", string>
>;

export function planFormErrors(form: PlanFormState, account: AccountDetail): PlanFormErrors {
  const errors: PlanFormErrors = {};
  const freeActive = account.houses.filter(
    (house) => house.status === "active" && form.houses[house.id] === "free",
  ).length;
  if (freeActive > FREE_LIMIT) errors.houses = "free";
  if (parseLimit(form.aiReplies) === "invalid") errors.aiReplies = "limit";
  if (parsePrice(form.proPrice) === "invalid") errors.proPrice = "price";
  if (parsePrice(form.businessPrice) === "invalid") errors.businessPrice = "price";
  const note = form.note.trim();
  if (note.length < 1 || note.length > 200) errors.note = "note";
  return errors;
}

/**
 * The body of `PUT …/plan`, only when the form has no errors: the houses whose plan changed, the
 * account's settings, and the `changedAt` the page was opened with (FR-040).
 */
export function planBody(form: PlanFormState, seen: AccountDetail): PlanChangeBody {
  return {
    properties: seen.houses
      .filter((house) => form.houses[house.id] !== house.plan)
      .map((house) => ({ propertyId: house.id, plan: form.houses[house.id]! })),
    aiReplies: parseLimit(form.aiReplies) as number | null,
    proPriceCents: parsePrice(form.proPrice) as number | null,
    businessPriceCents: parsePrice(form.businessPrice) as number | null,
    extraPropertyPlan: form.extra === "none" ? null : form.extra,
    note: form.note.trim(),
    expectedChangedAt: seen.changedAt,
  };
}

/** A top-up amount: a whole number from 1 to 100 000, or null. */
export function parseReplies(text: string): number | null {
  const value = text.trim().replace(/\s/g, "");
  if (!/^\d{1,6}$/.test(value)) return null;
  const number = Number(value);
  return number >= 1 && number <= 100_000 ? number : null;
}
