/**
 * The assistant's policy decision (feature 005 research R5, PRD §6.2). Mandatory escalations are
 * decided from the classification alone, before any answer is written. Since spec 025 the chat has
 * one mode: it answers from the guide or hands the guest off to the booking platform's messages.
 */
export const ESCALATIONS = [
  "none",
  "emergency",
  "malfunction",
  "complaint",
  "money",
  "reservation_change",
  "legal",
  "sensitive_request",
] as const;
export type Escalation = (typeof ESCALATIONS)[number];

export const SENTIMENTS = ["positive", "neutral", "negative", "very_negative"] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export const NEEDS_HOST_REASONS = [
  "emergency",
  "malfunction",
  "complaint",
  "money",
  "reservation_change",
  "legal",
  "not_confident",
  "check_failed",
  "limit",
  // Feature 011: the month's AI replies are used up.
  "monthly_limit",
  "unavailable",
] as const;
export type NeedsHostReason = (typeof NEEDS_HOST_REASONS)[number];

export interface Classification {
  /** BCP 47 language of the guest's message, for example "en" or "pt-BR". */
  language: string;
  /** A guide section kind, or `greeting`, or `other`. */
  topic: string;
  escalation: Escalation;
  sentiment: Sentiment;
  injection: boolean;
}

export type BeforeAnswer =
  | { kind: "hold"; reason: NeedsHostReason; emergency: boolean }
  | { kind: "pointer" }
  | { kind: "greeting" }
  | { kind: "answer" };

const ESCALATION_REASON: Partial<Record<Escalation, NeedsHostReason>> = {
  emergency: "emergency",
  malfunction: "malfunction",
  complaint: "complaint",
  money: "money",
  reservation_change: "reservation_change",
  legal: "legal",
};

/** Steps 1 to 5 of research R5. `overBudget` means a daily AI budget is used up. */
export function decideBeforeAnswer(
  classification: Classification,
  overBudget: boolean,
): BeforeAnswer {
  const reason = ESCALATION_REASON[classification.escalation];
  if (reason) return { kind: "hold", reason, emergency: reason === "emergency" };
  if (
    classification.escalation !== "sensitive_request" &&
    classification.sentiment === "very_negative"
  ) {
    return { kind: "hold", reason: "complaint", emergency: false };
  }
  if (classification.escalation === "sensitive_request") return { kind: "pointer" };
  if (overBudget) return { kind: "hold", reason: "limit", emergency: false };
  if (classification.topic === "greeting") return { kind: "greeting" };
  return { kind: "answer" };
}

/** What the answer call wrote (feature 007 research R2); `general` is an Extras answer. */
export const ANSWER_KINDS = ["grounded", "general", "clarify"] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];

export interface CandidateAnswer {
  answerable: boolean;
  needsHost: boolean;
  /** Spec 005 answers are all grounded. */
  kind?: AnswerKind;
}

export type AfterAnswer = { kind: "send" } | { kind: "hold"; reason: NeedsHostReason };

/**
 * Step 6 of feature 005 research R5 in the single mode (spec 025 research R1): send an answer that
 * the guide covers and that passes the checks; a clarifying question is sent once, never twice in a
 * row. Anything else hands the guest off.
 */
export function decideAfterAnswer(
  answer: CandidateAnswer,
  checksPassed: boolean,
  previousWasClarify = false,
): AfterAnswer {
  if (!answer.answerable || answer.needsHost) return { kind: "hold", reason: "not_confident" };
  if (answer.kind === "clarify" && previousWasClarify) {
    return { kind: "hold", reason: "not_confident" };
  }
  if (!checksPassed) return { kind: "hold", reason: "check_failed" };
  return { kind: "send" };
}

/** The section that holds a sensitive value the guest asked about (FR-010). */
export function pointerSectionKind(topic: string): "wifi" | "arrival" {
  return topic === "wifi" ? "wifi" : "arrival";
}
