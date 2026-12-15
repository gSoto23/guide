import type { AccountDetail, AccountStatus } from "@guidesk/contracts";

export type PlanId = AccountDetail["plan"];
export const PLAN_IDS: readonly PlanId[] = ["free", "pro", "business"];
export const LIMIT_KEYS = ["properties", "seats", "aiReplies"] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];

/** Status pills by meaning (C3, UI plan §5.3): success, waiting, neutral for demo accounts. */
export function accountStatusClass(status: AccountStatus): string {
  if (status === "at_cap") return "badge badge-waiting";
  if (status === "demo") return "badge badge-neutral";
  return "badge badge-success";
}

/** The plan form (spec 027 FR-033): custom limits as text, blank for the plan's own value. */
export interface PlanFormState {
  plan: PlanId;
  custom: Record<LimitKey, string>;
  note: string;
}

export function planForm(account: AccountDetail): PlanFormState {
  const text = (value: number | null) => (value === null ? "" : String(value));
  return {
    plan: account.plan,
    custom: {
      properties: text(account.custom.properties),
      seats: text(account.custom.seats),
      aiReplies: text(account.custom.aiReplies),
    },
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

export type PlanFormErrors = Partial<Record<LimitKey | "note", string>>;

export function planFormErrors(form: PlanFormState): PlanFormErrors {
  const errors: PlanFormErrors = {};
  for (const key of LIMIT_KEYS) {
    if (parseLimit(form.custom[key]) === "invalid") errors[key] = "limit";
  }
  const note = form.note.trim();
  if (note.length < 1 || note.length > 200) errors.note = "note";
  return errors;
}

/** The body of `PUT …/plan`; only when the form has no errors. */
export function planBody(form: PlanFormState, seen: Pick<AccountDetail, "plan" | "custom">) {
  const limit = (key: LimitKey) => parseLimit(form.custom[key]) as number | null;
  return {
    plan: form.plan,
    custom: {
      properties: limit("properties"),
      seats: limit("seats"),
      aiReplies: limit("aiReplies"),
    },
    note: form.note.trim(),
    expected: { plan: seen.plan, custom: seen.custom },
  };
}

/** A top-up amount: a whole number from 1 to 100 000, or null. */
export function parseReplies(text: string): number | null {
  const value = text.trim().replace(/\s/g, "");
  if (!/^\d{1,6}$/.test(value)) return null;
  const number = Number(value);
  return number >= 1 && number <= 100_000 ? number : null;
}
