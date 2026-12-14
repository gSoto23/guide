import type { OnboardingPath } from "../onboarding.js";

/**
 * "Add property" starting options (FR-008): «A mano» and «Con la plantilla» since spec 032b, which
 * moved reading the listing into the guide builder. The onboarding answers from spec 001 decide
 * which one is recommended.
 */
export const START_OPTIONS = ["blank", "csv"] as const;
export type StartOption = (typeof START_OPTIONS)[number];

export interface StartOptionsInput {
  /** The host's path from the onboarding answers (`derivePath`). */
  path: OnboardingPath;
}

export interface OrderedStartOption {
  option: StartOption;
  recommended: boolean;
}

/** Both options in a fixed order; the template is recommended to managers, by hand to the rest. */
export function orderStartOptions(input: StartOptionsInput): OrderedStartOption[] {
  const recommended: StartOption = input.path === "manager" ? "csv" : "blank";
  return START_OPTIONS.map((option) => ({ option, recommended: option === recommended }));
}
