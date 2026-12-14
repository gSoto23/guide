import { todayIn } from "../properties/stays.js";

/**
 * Analytics (feature 010 research R2, R3; spec 032c): periods by the property's local day and the
 * outcome of each guest question from its trace.
 */
export const ANALYTICS_PERIODS = [7, 30, 90] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

export const QUESTION_OUTCOMES = ["automatic", "escalated"] as const;
export type QuestionOutcome = (typeof QUESTION_OUTCOMES)[number];

/** Topics a question can have (the assistant's topics without greetings, spec 007). */
export const ANALYTICS_TOPICS = [
  "arrival",
  "wifi",
  "house_rules",
  "appliances",
  "amenities",
  "parking",
  "local_recommendations",
  "emergency",
  "checkout",
  "other",
] as const;
export type AnalyticsTopic = (typeof ANALYTICS_TOPICS)[number];

const DAY_MS = 86_400_000;

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export interface PeriodBounds {
  /** Today in the zone (the last day of the period). */
  today: string;
  /** First day of the period. */
  from: string;
}

/** The period ending today in `timeZone` (UTC when null). */
export function periodBounds(
  days: AnalyticsPeriod,
  timeZone: string | null,
  now: Date = new Date(),
): PeriodBounds {
  const today = todayIn(timeZone ?? "UTC", now);
  return { today, from: shiftDay(today, -(days - 1)) };
}

/** Every day from `from` to `to` (YYYY-MM-DD, inclusive). */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = shiftDay(day, 1)) days.push(day);
  return days;
}

/**
 * The outcome of a guest question from its trace, or null when it isn't a question. Since spec 025
 * the assistant either answers or hands the guest off to the booking platform (escalated).
 */
export function questionOutcome(decision: string): QuestionOutcome | null {
  switch (decision) {
    case "answered":
    case "pointer":
      return "automatic";
    case "held":
    case "paused":
      return "escalated";
    default:
      return null;
  }
}

/** The topic to count for a classification; greetings aren't questions and unknown topics are `other`. */
export function countedTopic(topic: unknown): AnalyticsTopic | null {
  if (topic === "greeting") return null;
  return typeof topic === "string" && (ANALYTICS_TOPICS as readonly string[]).includes(topic)
    ? (topic as AnalyticsTopic)
    : "other";
}
