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

/** A guest's first name, all Inicio and «Compartir» show of it (spec 038 FR-016, FR-024). */
export function firstName(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}

/** Rows of «Por hacer» on Inicio, and the repeated questions among them (spec 038 FR-013, FR-014). */
export const HOME_TODO_LIMIT = 5;
export const HOME_QUESTION_LIMIT = 2;

export interface HomeTaskFacts<Request, Question, Guide> {
  /** Null when nothing waits for approval. */
  requests: Request | null;
  /** The most repeated pending questions, first the one asked most; `count` is how many times. */
  questions: (Question & { count: number })[];
  /** Every pending question, shown or not. */
  pendingQuestions: number;
  /** Every guide to finish or complete, in order. */
  guides: Guide[];
  payout: boolean;
}

/**
 * «Por hacer» (spec 038 FR-013, FR-014): requests, the two most repeated questions, guides and
 * payout details, five rows at most; `rest` is what those rows leave out, which Inicio links to, so
 * no task disappears.
 */
export function homeTasks<Request, Question, Guide>(
  facts: HomeTaskFacts<Request, Question, Guide>,
): {
  requests: Request | null;
  questions: (Question & { count: number })[];
  guides: Guide[];
  payout: boolean;
  rest: { questions: number; guides: number; payout: boolean };
} {
  const questions = facts.questions.slice(0, HOME_QUESTION_LIMIT);
  const room = HOME_TODO_LIMIT - (facts.requests ? 1 : 0) - questions.length;
  const guides = facts.guides.slice(0, room);
  const payout = facts.payout && guides.length < room;
  return {
    requests: facts.requests,
    questions,
    guides,
    payout,
    rest: {
      questions:
        facts.pendingQuestions - questions.reduce((sum, question) => sum + question.count, 0),
      guides: facts.guides.length - guides.length,
      payout: facts.payout && !payout,
    },
  };
}

/**
 * A guide is a task until it is published and complete (spec 038 FR-015): the unpublished first,
 * then the least complete; equal ones keep their order.
 */
export function guidesToFinish<G extends { published: boolean; completeness: number }>(
  guides: readonly G[],
): G[] {
  return guides
    .filter((guide) => !guide.published || guide.completeness < 100)
    .sort((a, b) => Number(a.published) - Number(b.published) || a.completeness - b.completeness);
}
