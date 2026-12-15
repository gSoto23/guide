import { z } from "zod";
import { DEFAULT_SECTION_KIND_VALUES } from "./values.js";

/**
 * The host's daily screens (spec 032a, contracts/host-api.md): Inicio, the month in a house,
 * Preguntas and the month of extras requests. Amounts are whole units of their currency; days
 * are `YYYY-MM-DD` and months `YYYY-MM`.
 */

export interface HomeSummary {
  date: string;
  tiles: {
    arrivingToday: number;
    pendingRequests: number;
    pendingQuestions: number;
    /** Only for those who manage earnings (spec 031 FR-024). */
    generatedThisMonthCrc?: number;
  };
  movements: {
    day: "today" | "tomorrow";
    kind: "arrives" | "leaves";
    stayId: string;
    propertyId: string;
    propertyName: string;
    guests: number | null;
    channel: string;
  }[];
  todos: (
    | { kind: "approve_requests"; count: number }
    | { kind: "answer_questions"; count: number }
    | { kind: "finish_guide"; propertyId: string; propertyName: string }
    | { kind: "more_guides"; count: number }
    | { kind: "add_payout_details" }
  )[];
  steps: { key: "property" | "guide" | "calendar" | "share" | "payout"; done: boolean }[];
}

export interface PropertyMonth {
  month: string;
  guideOpens: number;
  answeredQuestions: number;
  purchases: number;
  /** Only for those who manage earnings. */
  generatedCrc?: number;
}

export type QuestionReasonCode = "no_info" | "reply_cap";

export interface HostQuestion {
  traceId: string;
  propertyId: string;
  propertyName: string;
  at: string;
  text: string | null;
  reason: QuestionReasonCode;
  resolution?: { outcome: "saved" | "discarded"; at: string; by: string | null };
}

export interface HostQuestionPage {
  items: HostQuestion[];
  counts: { pending: number };
  next: string | null;
}

export interface HostQuestionDetail {
  question: HostQuestion;
  /** The house guide's own sections, in order; the portal names them as the builder does. */
  blocks: { id: string; kind: string; title: Partial<Record<"es" | "en", string>> | null }[];
  hasUnpublishedChanges: boolean;
  canSave: boolean;
}

/**
 * A pending question group (spec 035 R11, contracts/v2a-api.md): the questions whose text has the
 * same key. A question with no text is a group of its own, with a `null` key.
 */
export interface HostQuestionGroup {
  key: string | null;
  /** The latest question's text and reason. */
  text: string | null;
  reason: QuestionReasonCode;
  count: number;
  houses: { id: string; name: string }[];
  latestAt: string;
  /** Newest first. */
  traceIds: string[];
}

export interface HostQuestionGroupPage {
  groups: HostQuestionGroup[];
  /** The number of questions, not groups (it feeds «Sin respuesta» on Inicio). */
  counts: { pending: number };
  next: string | null;
}

export const questionListQuerySchema = z
  .object({
    status: z.enum(["pending", "resolved"]).default("pending"),
    /** Spec 035 R11: pending questions only; resolved ones stay one by one. */
    grouped: z.enum(["true", "false"]).optional(),
    propertyId: z.uuid().optional(),
    cursor: z.string().max(200).optional(),
  })
  .refine((query) => query.grouped !== "true" || query.status === "pending", {
    message: "Only pending questions are grouped",
    path: ["grouped"],
  });
export type QuestionListQuery = z.infer<typeof questionListQuerySchema>;

/** An answer the host adds to the guide from Preguntas (FR-023, FR-024). */
export const questionSaveSchema = z.object({
  sectionId: z.uuid(),
  text: z.string().trim().min(1).max(2000),
  publish: z.boolean(),
  confirmCodes: z.boolean().optional(),
});
export type QuestionSaveBody = z.infer<typeof questionSaveSchema>;

export interface QuestionSaveResult {
  outcome: "saved";
  published: boolean;
  itemId: string;
}

/** The questions of a group, or those ticked for «Descartar» (spec 035 R11). */
const traceIdsSchema = z.array(z.uuid()).min(1).max(1000);

/**
 * One answer for a whole group (spec 035 R11): into the block of `sectionKind` in each house, or
 * into `sectionId` when every question is in one house.
 */
export const questionGroupAnswerSchema = z
  .object({
    traceIds: traceIdsSchema,
    sectionKind: z.enum(DEFAULT_SECTION_KIND_VALUES).optional(),
    sectionId: z.uuid().optional(),
    text: z.string().trim().min(1).max(2000),
    publish: z.boolean(),
    confirmCodes: z.boolean().optional(),
  })
  .refine((body) => (body.sectionKind === undefined) !== (body.sectionId === undefined), {
    message: "Give sectionKind or sectionId",
    path: ["sectionKind"],
  });
export type QuestionGroupAnswerBody = z.infer<typeof questionGroupAnswerSchema>;

/** A house without a block of that kind is skipped; its questions stay pending. */
export interface QuestionGroupAnswerResult {
  saved: { propertyId: string; itemId: string; published: boolean }[];
  skipped: { propertyId: string; reason: "no_block" }[];
}

export const questionDiscardManySchema = z.object({ traceIds: traceIdsSchema });
export type QuestionDiscardManyBody = z.infer<typeof questionDiscardManySchema>;

export const requestsSummaryQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});

export interface RequestsMonthSummary {
  month: string;
  total: number;
  approved: number;
  rejected: number;
  approvedAmounts: { currency: string; amount: number }[];
}

/**
 * A house's own channel for extras requests (spec 032a Q6): each field, when set, replaces the
 * workspace's for that house; `workspace` is what applies otherwise (enabled values only).
 */
export interface PropertyExtrasContact {
  whatsappNumber: string | null;
  email: string | null;
  workspace: { whatsappNumber: string | null; email: string | null };
}

/** Both null removes the house's own channel. Phones in any common format; stored as digits. */
export const propertyExtrasContactPutSchema = z
  .object({
    whatsappNumber: z.string().trim().max(40).nullable(),
    email: z.email().max(254).nullable(),
  })
  .strict();
export type PropertyExtrasContactPutBody = z.infer<typeof propertyExtrasContactPutSchema>;
