import { z } from "zod";

/**
 * Earnings and payouts (spec 031, contracts/money-api.md). Amounts are whole colones; months are
 * `YYYY-MM` and days `YYYY-MM-DD`. A statement's invoice reference is simulated until OQ-01.
 */
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const daySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

// --- Admin A5: collections from businesses ---

export const collectionsQuerySchema = z.object({ month: monthSchema.optional() });

/** «Marcar pagado»: the day the money arrived (or left, when Guidesk pays a shop) and how. */
export const statementPaymentSchema = z
  .object({ paidOn: daySchema, method: z.enum(["transfer", "sinpe_movil"]) })
  .strict();
export type StatementPaymentInput = z.infer<typeof statementPaymentSchema>;

/** «Registrar llamada»: a short note, at most 300 characters. */
export const statementCallSchema = z.object({ note: z.string().trim().min(1).max(300) }).strict();

/**
 * How A5 shows a statement: due, overdue, overdue after both reminders (`call`), paid, Guidesk
 * pays the shop, Guidesk paid the shop, or a zero total settled at the close.
 */
export type StatementDisplay =
  "due" | "overdue" | "call" | "paid" | "guidesk_pays" | "guidesk_paid" | "settled_zero";

export interface AdminStatementRow {
  id: string;
  business: { id: string; name: string };
  commissionCrc: number;
  creditsCrc: number;
  /** Negative when Guidesk pays the shop. */
  totalCrc: number;
  status: "sent" | "overdue" | "paid";
  display: StatementDisplay;
  invoiceReference: string;
  dueOn: string;
  paidOn: string | null;
  paidMethod: "transfer" | "sinpe_movil" | "none" | null;
  /** Reminder emails sent: on the 11th, then the 15th. */
  reminders: number;
  call: { at: string; by: string; note: string } | null;
  /** False when the business has no owner access to email. */
  hasOwnerEmail: boolean;
}

export interface AdminCollectionsTile {
  amountCrc: number;
  count: number;
}

export interface AdminCollections {
  month: string;
  /** The day the month's statements went out, in Costa Rica; null before the close. */
  issuedOn: string | null;
  tiles: {
    commissions: AdminCollectionsTile;
    collected: AdminCollectionsTile;
    overdue: AdminCollectionsTile;
  };
  statements: AdminStatementRow[];
}

// --- Host H12: earnings ---

export const earningsQuerySchema = z.object({ month: monthSchema.optional() });

/**
 * A share's status: the business has not paid its statement yet, the payout it goes in, passing
 * to the next payout (host total under ₡5,000), in an exported bank list, paid, or no date while
 * next year's holidays are missing.
 */
export type EarningStatus = "waiting" | "scheduled" | "rolls_over" | "frozen" | "paid" | "undated";

export interface EarningRow {
  purchaseId: string;
  earnedAt: string;
  property: { id: string; name: string } | null;
  business: { id: string; name: string };
  purchaseCrc: number;
  shareCrc: number;
  status: EarningStatus;
  payoutOn: string | null;
  paidOn: string | null;
}

export interface PayoutDetailsSummary {
  method: "iban" | "sinpe_movil";
  /** «IBAN ···· 1234»: the only part of the details any screen shows. */
  hint: string;
  changedAt: string;
}

export interface HostEarnings {
  month: string;
  tiles: {
    generatedCrc: number;
    generatedCount: number;
    next: { payoutOn: string; amountCrc: number; rollsOver: boolean } | null;
    paidThisYearCrc: number;
    paidThisYearCount: number;
  };
  /** The month's purchases with a share, newest first, at most 500. */
  rows: EarningRow[];
  /** Every share not yet paid, in any month. */
  unpaidCrc: number;
  details: PayoutDetailsSummary | null;
}
