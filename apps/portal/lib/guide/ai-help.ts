import type { Problem } from "../api";
import { problemNumber, problemString } from "../properties-api";

/** What the portal says when a property used its monthly AI help (spec 027 FR-037). */
export type AiHelpLimit = {
  cap: number;
  /** The renewal day, such as «1 de enero». */
  date: string;
};

/**
 * The cap and renewal day of an `ai_help_limit_reached` refusal, or null for any other problem.
 * The cap counts per UTC calendar month, so the renewal is read in UTC: always the 1st.
 */
export function aiHelpLimit(problem: Problem | null, locale: string): AiHelpLimit | null {
  if (problem?.code !== "ai_help_limit_reached") return null;
  const cap = problemNumber(problem, "cap");
  const renewsAt = problemString(problem, "renewsAt");
  if (cap === undefined || !renewsAt) return null;
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(renewsAt));
  return { cap, date };
}
