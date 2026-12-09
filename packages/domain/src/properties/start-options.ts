import type { OnboardingPath } from "../onboarding.js";

/**
 * "Add property" starting options (FR-008). The onboarding answers from spec 001 decide which one
 * is recommended and shown first.
 */
export const START_OPTIONS = ["listing", "csv", "blank"] as const;
export type StartOption = (typeof START_OPTIONS)[number];

export interface StartOptionsInput {
  /** The host's path from the onboarding answers (`derivePath`). */
  path: OnboardingPath;
  /** Paths that exist in this build. */
  available: readonly StartOption[];
}

export interface OrderedStartOption {
  option: StartOption;
  recommended: boolean;
}

/**
 * Orders the options with the recommended one first: CSV for managers, listing text for
 * individual hosts. Blank is always last.
 */
export function orderStartOptions(input: StartOptionsInput): OrderedStartOption[] {
  const order: StartOption[] =
    input.path === "manager" ? ["csv", "listing", "blank"] : ["listing", "csv", "blank"];
  return order
    .filter((option) => input.available.includes(option))
    .map((option, index) => ({ option, recommended: index === 0 }));
}
