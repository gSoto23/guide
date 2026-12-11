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
