import { z } from "zod";

/**
 * Admin «Resumen» (A1) and «Compras y auditoría» (A4), spec 033 (contracts/admin-audit-api.md).
 * Money is whole colones; months are `YYYY-MM` in Costa Rica time. Codes are masked except where a
 * staff member looked one up (FR-032), and locations are verdicts, never coordinates (FR-018).
 */
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const includeDemoSchema = z.enum(["true", "false"]).optional();
const pageSchema = z.coerce.number().int().min(1).max(10_000).optional();
const noteSchema = z.string().trim().min(1).max(500);

// --- Queries and bodies ---

export const adminSummaryQuerySchema = z
  .object({ month: monthSchema.optional(), includeDemo: includeDemoSchema })
  .strict();

export const auditWarningsQuerySchema = z
  .object({
    status: z.enum(["open", "reviewed"]).optional(),
    page: pageSchema,
    includeDemo: includeDemoSchema,
  })
  .strict();

export const auditPurchasesQuerySchema = z
  .object({
    tab: z.enum(["invoices", "all"]),
    month: monthSchema.optional(),
    businessId: z.uuid().optional(),
    codeId: z.uuid().optional(),
    page: pageSchema,
    includeDemo: includeDemoSchema,
  })
  .strict();

export const missingReportsQuerySchema = z
  .object({
    status: z.enum(["pending", "reviewed"]).optional(),
    page: pageSchema,
    includeDemo: includeDemoSchema,
  })
  .strict();

/** «Marcar revisado» on a warning or a report: a note of 1 to 500 characters. */
export const auditNoteSchema = z.object({ note: noteSchema }).strict();
export type AuditNoteInput = z.infer<typeof auditNoteSchema>;

/** «Factura correcta» or «Pedir aclaración» with the question. */
export const purchaseReviewSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("correct") }).strict(),
  z.object({ outcome: z.literal("clarification"), question: noteSchema }).strict(),
]);
export type PurchaseReviewInput = z.infer<typeof purchaseReviewSchema>;

/** The «Todas las compras» code filter: the typed code goes in a body, never a URL. */
export const codeLookupSchema = z.object({ code: z.string().trim().min(1).max(40) }).strict();
export type CodeLookupInput = z.infer<typeof codeLookupSchema>;

// --- Shared shapes ---

export interface MaskedCode {
  /** Null once the code was deleted with its stay. */
  codeId: string | null;
  /** `LF-••••-7KQ2`, or the full code in rows filtered by a looked-up code. */
  masked: string;
}

export interface AuditBusinessRef {
  id: string;
  name: string;
  status: "active" | "warned" | "out";
  demo: boolean;
}

export interface AuditCounts {
  /** Open warnings. */
  warnings: number;
  /** Live purchases with no review or a clarification asked. */
  invoices: number;
  /** Of those, the ones flagged (away, late, odd time, code warned). */
  invoicesFlagged: number;
  /** Pending missing-purchase reports. */
  missing: number;
}

export interface AuditPage<T> {
  items: T[];
  page: number;
  hasMore: boolean;
  counts: AuditCounts;
}

// --- A1 ---

export interface AdminSummary {
  month: string;
  /** The selector: this month and the previous 12, newest first. */
  months: string[];
  /** The day of the month for the current month, else null. */
  asOfDay: number | null;
  tiles: {
    purchases: number;
    salesCrc: number;
    commissionCrc: number;
    businessesActive: number;
    businessesInNetwork: number;
  };
  /** As of now, whatever the month chosen (FR-004). */
  pending: {
    overdue: { count: number; totalCrc: number };
    warnings: number;
    invoices: { count: number; flagged: number };
    missing: number;
    notRegistering: number;
  };
  sales: {
    top: { business: AuditBusinessRef; salesCrc: number }[];
    others: { count: number; salesCrc: number } | null;
  };
  split: { hostCrc: number; guideskCrc: number };
}

// --- A4: warnings ---

export const AUDIT_WARNING_ROW_RULES = [
  "heavy_day",
  "heavy_validity",
  "heavy_same_business",
  "business_paused",
  "access_locked",
  "points_shortfall",
  "device_time_odd",
] as const;

export interface AuditReview {
  /** The reviewer's name or email; null once the account is gone. */
  by: string | null;
  at: string;
  note: string;
}

export interface AuditWarningRow {
  id: string;
  rule: (typeof AUDIT_WARNING_ROW_RULES)[number];
  code: MaskedCode | null;
  /** The warning's business first; for `heavy_day`, the code's other businesses that day. */
  businesses: AuditBusinessRef[];
  detail: { day?: string; purchases?: number; minutes?: number; missingPoints?: number };
  createdAt: string;
  /** A `business_paused` warning whose business is still paused: «Levantar pausa» shows. */
  paused: boolean;
  review: AuditReview | null;
}

export interface NotRegisteringRow {
  business: AuditBusinessRef;
  validations: number;
  bookings: number;
}

export type AuditWarningsPage = AuditPage<AuditWarningRow> & {
  /** The current month's businesses that don't register (FR-020); on page 1 of `open` only. */
  notRegistering: NotRegisteringRow[];
};

// --- A4: purchases ---

export type AuditLocationVerdict =
  | { kind: "at_business" }
  | { kind: "away"; meters: number }
  | { kind: "no_business_pin" }
  | { kind: "purged" };

export interface AuditPurchaseRow {
  id: string;
  business: AuditBusinessRef;
  code: MaskedCode;
  totalCrc: number;
  /** Guidesk's and the host's commissions together. */
  commissionCrc: number;
  deviceTime: string;
  receivedAt: string;
  late: boolean;
  location: AuditLocationVerdict;
  oddTime: boolean;
  codeWarned: boolean;
  state: "registered" | "corrected" | "cancelled";
  review: "pending" | "correct" | "clarification";
}

export interface AuditPurchaseDetail extends AuditPurchaseRow {
  /** A signed link that lasts minutes; null while the photo is not ready or was purged. */
  photo: { url: string } | null;
  validatedAt: string;
  /** The business has an active owner to write to (FR-023). */
  businessContact: boolean;
  reviewDetail: { by: string | null; at: string; question: string | null } | null;
}

export interface CodeLookup {
  codeId: string;
  code: string;
}

// --- A4: missing-purchase reports ---

export interface MissingReportRow {
  id: string;
  business: AuditBusinessRef;
  purchaseDate: string;
  approxAmountCrc: number;
  /** The guest's note. */
  note: string | null;
  code: MaskedCode;
  createdAt: string;
  review: AuditReview | null;
}

/** `409 already_reviewed`: who got there first. */
export interface AlreadyReviewedProblem {
  code: "already_reviewed";
  by: string | null;
  at: string;
}
