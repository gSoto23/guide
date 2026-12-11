/**
 * Pure rules of the host's daily screens (spec 032a): the guide's state on a property card, the
 * reason an unanswered question shows, the first steps on Inicio, and today and tomorrow in a
 * house's time zone.
 */

/** «Guía publicada», or «Guía al N %» while the guide is not published (FR-010). */
export type GuideState = { kind: "published" } | { kind: "unfinished"; completeness: number };

export function guideState(
  guide: { status: "draft" | "published" | "unpublished"; completeness: number } | null,
): GuideState {
  if (guide?.status === "published") return { kind: "published" };
  return { kind: "unfinished", completeness: guide?.completeness ?? 0 };
}

/** Why the chat could not answer, as Preguntas shows it (FR-021). */
export const QUESTION_REASONS = ["no_info", "reply_cap"] as const;
export type QuestionReason = (typeof QUESTION_REASONS)[number];

/** The agent trace reasons that make a guest question unanswered, and their H9 reason. */
export const UNANSWERED_TRACE_REASONS = {
  not_confident: "no_info",
  monthly_limit: "reply_cap",
} as const satisfies Record<string, QuestionReason>;

export function questionReason(traceReason: string | null | undefined): QuestionReason | null {
  if (!traceReason || !Object.hasOwn(UNANSWERED_TRACE_REASONS, traceReason)) return null;
  return UNANSWERED_TRACE_REASONS[traceReason as keyof typeof UNANSWERED_TRACE_REASONS];
}

/** Inicio's first steps (FR-009); the payout step only for those who manage earnings. */
export const FIRST_STEPS = ["property", "guide", "calendar", "share", "payout"] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

export function firstSteps(
  facts: Record<FirstStep, boolean>,
  withPayout: boolean,
): { key: FirstStep; done: boolean }[] {
  return FIRST_STEPS.filter((key) => withPayout || key !== "payout").map((key) => ({
    key,
    done: facts[key],
  }));
}

/** Today and tomorrow as calendar dates in a time zone (FR-007). */
export function dayWindow(
  timeZone: string,
  now: Date = new Date(),
): {
  today: string;
  tomorrow: string;
} {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const next = new Date(`${today}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { today, tomorrow: next.toISOString().slice(0, 10) };
}
