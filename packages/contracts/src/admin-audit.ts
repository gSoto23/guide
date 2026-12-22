import { z } from "zod";

/**
 * Admin «Resumen» (A1) and «Compras y auditoría» (A4), spec 033 (contracts/admin-audit-api.md).
 * Money is whole colones; months are `YYYY-MM` in Costa Rica time. Codes are masked except where a
 * staff member looked one up (FR-032), and locations are verdicts, never coordinates (FR-018).
 */
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const pageSchema = z.coerce.number().int().min(1).max(10_000).optional();
const noteSchema = z.string().trim().min(1).max(500);

// --- Queries and bodies ---

export const adminSummaryQuerySchema = z.object({ month: monthSchema.optional() }).strict();

export const auditWarningsQuerySchema = z
  .object({
    status: z.enum(["open", "reviewed"]).optional(),
    page: pageSchema,
  })
  .strict();

export const auditPurchasesQuerySchema = z
  .object({
    tab: z.enum(["invoices", "all"]),
    month: monthSchema.optional(),
    businessId: z.uuid().optional(),
    codeId: z.uuid().optional(),
    /** Spec 039: `none` keeps the purchases registered without a receipt photo («Sin foto»). */
    photo: z.enum(["none"]).optional(),
    page: pageSchema,
  })
  .strict();

/**
 * Spec 039 review: «Exportar» on «Compras» downloads the list it shows, every page of it, with the
 * same filters.
 */
export const auditPurchasesExportQuerySchema = auditPurchasesQuerySchema.omit({ page: true });

export const missingReportsQuerySchema = z
  .object({
    status: z.enum(["pending", "reviewed"]).optional(),
    page: pageSchema,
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

/** A whole number of colones a purchase may total (spec 029 FR-017). */
const totalSchema = z.number().int().min(1).max(5_000_000);

/**
 * Spec 033b: «Corregir monto» (FR-001, FR-003). `expectedTotalCrc` is the total staff saw; the
 * database refuses the change when the purchase moved since (research R2).
 */
export const purchaseCorrectionSchema = z
  .object({ totalCrc: totalSchema, expectedTotalCrc: totalSchema, reason: noteSchema })
  .strict();
export type PurchaseCorrectionInput = z.infer<typeof purchaseCorrectionSchema>;

/** Spec 033b: «Anular compra» (FR-002). */
export const purchaseCancellationSchema = z
  .object({ expectedTotalCrc: totalSchema, reason: noteSchema })
  .strict();
export type PurchaseCancellationInput = z.infer<typeof purchaseCancellationSchema>;

/** Spec 033b: «Revertir canje» (FR-007), the whole redemption. */
export const redemptionReversalSchema = z.object({ reason: noteSchema }).strict();
export type RedemptionReversalInput = z.infer<typeof redemptionReversalSchema>;

/** Spec 033b: «Canjes» in «Todas las compras» (FR-015); a code spans every month. */
export const auditRedemptionsQuerySchema = z
  .object({
    month: monthSchema.optional(),
    businessId: z.uuid().optional(),
    codeId: z.uuid().optional(),
    page: pageSchema,
  })
  .strict();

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
    /** Spec 039 (drawing 01): «1 con aviso». */
    businessesWarned: number;
    /** Spec 039: active businesses with a pin, an offer or a photo missing («1 incompleto»). */
    businessesIncomplete: number;
    /** Spec 039: «Cuentas de anfitriones», active accounts and their active houses. */
    hostAccounts: number;
    hostProperties: number;
  };
  /** As of now, whatever the month chosen (FR-004). */
  pending: {
    /**
     * Unpaid past their due day in Costa Rica. `count` and `totalCrc` are per statement;
     * `businesses`: the first two businesses by their oldest late statement, then by name, each
     * once, of `businessCount` (spec 039 FR-109); `month`: the oldest one's, the month «Ver cobros»
     * opens; null with none.
     */
    overdue: {
      count: number;
      businessCount: number;
      totalCrc: number;
      businesses: string[];
      month: string | null;
    };
    warnings: number;
    /** Spec 039: the newest open warning, for its sentence under the count. */
    latestWarning: Pick<AuditWarningRow, "rule" | "detail"> | null;
    /** `away`: of those, registered away from the business (spec 039). */
    invoices: { count: number; flagged: number; away: number };
    missing: number;
    /** Spec 039: the oldest pending report, for its business and amount under the count. */
    oldestMissing: { business: string; approxAmountCrc: number } | null;
    notRegistering: number;
    /** Spec 039: accounts whose card was declined, and the first by name with its next try. */
    cardFailed: {
      count: number;
      first: { workspaceId: string; name: string; nextAttemptOn: string | null } | null;
    };
  };
  sales: {
    top: { business: AuditBusinessRef; salesCrc: number }[];
    others: { count: number; salesCrc: number } | null;
  };
  split: { hostCrc: number; guideskCrc: number };
}

/** Spec 039: the menu's counts, as of now (drawings 01 to 08). */
export interface AdminBadges {
  /** Purchases to review, open warnings and pending reports together. */
  purchases: number;
  /** Statements unpaid past their due day, as «Resumen» counts them. */
  collections: number;
  /** Accounts whose card was declined. */
  accounts: number;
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
  /** Spec 039 FR-032: the business gave a receipt photo; «Sin foto» otherwise (not an alert). */
  hasPhoto: boolean;
  oddTime: boolean;
  codeWarned: boolean;
  state: "registered" | "corrected" | "cancelled";
  review: "pending" | "correct" | "clarification";
}

export interface AuditPurchaseDetail extends AuditPurchaseRow {
  /**
   * A signed link that lasts minutes; null while the photo is not ready, was purged, or was never
   * given (`hasPhoto` false).
   */
  photo: { url: string } | null;
  validatedAt: string;
  /** The business has an active owner to write to (FR-023). */
  businessContact: boolean;
  /** Spec 039 (drawing 05, «Registrada por»): the role of the access that registered it. */
  registeredBy: "owner" | "cashier" | null;
  reviewDetail: { by: string | null; at: string; question: string | null } | null;
  /**
   * Spec 033b: Guidesk's and the host's rates, in basis points, for the correction preview; each
   * share is rounded on its own, as the database does.
   */
  commissionRates: { guideskBp: number; hostBp: number };
  /** Spec 033b (FR-014): staff's corrections and cancellation, newest first. */
  staffChanges: AuditStaffChange[];
}

export interface AuditStaffChange {
  kind: "correction" | "cancellation";
  totalBeforeCrc: number;
  /** Null for a cancellation. */
  totalAfterCrc: number | null;
  reason: string;
  by: string | null;
  at: string;
}

// --- A4: redemptions (spec 033b) ---

export interface AuditRedemptionRow {
  id: string;
  business: AuditBusinessRef;
  code: MaskedCode;
  points: number;
  createdAt: string;
  reversed: boolean;
}

/**
 * A redemption for staff (FR-016). No agreed cost: Estado shows none for redemptions (founder
 * decision, 2026-12-10), and staff see the shop's credits in Cobros.
 */
export interface AuditRedemptionDetail extends AuditRedemptionRow {
  items: Array<{ name: string; points: number }>;
  reversal: { reason: string; by: string | null; at: string } | null;
  /** The shop has an active owner to write to (FR-013). */
  businessContact: boolean;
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
