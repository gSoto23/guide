/**
 * The statement line rule (spec 031 FR-002 to FR-004, research D1, ADR-0012). For each purchase of
 * the business made before the month's end, bill its current commission minus what earlier lines
 * billed; each redemption without a line becomes a credit of its agreed cost; each redemption
 * staff reversed after it was credited gives that credit back (spec 033b FR-009). Totals are the
 * sums of the lines, never rounded again.
 */
export interface BillablePurchase {
  purchaseId: string;
  /** `YYYY-MM`, in the business's time zone. */
  madeMonth: string;
  totalCrc: number;
  /** Guidesk's plus the host's commission as stored; 0 once cancelled. */
  commissionCrc: number;
  live: boolean;
  /** What earlier statement lines billed for it. */
  billedCrc: number;
  hasLine: boolean;
}

export interface CreditableRedemption {
  redemptionId: string;
  costCrc: number;
}

/** A redemption staff reversed after a statement credited it (spec 033b, research R3). */
export interface CreditableReversal {
  redemptionId: string;
  costCrc: number;
  /** `YYYY-MM` it was redeemed, in the business's time zone. */
  madeMonth: string;
}

export type StatementLineDraft =
  | { kind: "purchase"; purchaseId: string; amountCrc: number }
  | {
      kind: "adjustment";
      purchaseId: string;
      amountCrc: number;
      note: "late" | "correction";
      madeMonth: string;
    }
  | { kind: "credit"; redemptionId: string; amountCrc: number }
  | { kind: "reversal"; redemptionId: string; amountCrc: number; madeMonth: string };

export interface StatementDraft {
  lines: StatementLineDraft[];
  purchasesCount: number;
  salesCrc: number;
  commissionCrc: number;
  creditsCrc: number;
  totalCrc: number;
}

/** The lines and totals of a business's statement for `month`; no lines means no statement. */
export function statementLines(
  month: string,
  purchases: readonly BillablePurchase[],
  redemptions: readonly CreditableRedemption[],
  reversals: readonly CreditableReversal[] = [],
): StatementDraft {
  const lines: StatementLineDraft[] = [];
  let purchasesCount = 0;
  let salesCrc = 0;
  for (const row of purchases) {
    if (row.madeMonth > month) continue;
    const amountCrc = row.commissionCrc - row.billedCrc;
    if (!row.hasLine) {
      if (!row.live) continue;
      purchasesCount += 1;
      salesCrc += row.totalCrc;
      lines.push(
        row.madeMonth === month
          ? { kind: "purchase", purchaseId: row.purchaseId, amountCrc }
          : {
              kind: "adjustment",
              purchaseId: row.purchaseId,
              amountCrc,
              note: "late",
              madeMonth: row.madeMonth,
            },
      );
    } else if (amountCrc !== 0) {
      lines.push({
        kind: "adjustment",
        purchaseId: row.purchaseId,
        amountCrc,
        note: "correction",
        madeMonth: row.madeMonth,
      });
    }
  }
  for (const row of redemptions) {
    lines.push({ kind: "credit", redemptionId: row.redemptionId, amountCrc: row.costCrc });
  }
  // The credit given back counts like an adjustment: what the shop owes goes up (research R3).
  for (const row of reversals) {
    lines.push({
      kind: "reversal",
      redemptionId: row.redemptionId,
      amountCrc: row.costCrc,
      madeMonth: row.madeMonth,
    });
  }
  const commissionCrc = lines.reduce(
    (sum, line) => (line.kind === "credit" ? sum : sum + line.amountCrc),
    0,
  );
  const creditsCrc = lines.reduce(
    (sum, line) => (line.kind === "credit" ? sum + line.amountCrc : sum),
    0,
  );
  return {
    lines,
    purchasesCount,
    salesCrc,
    commissionCrc,
    creditsCrc,
    totalCrc: commissionCrc - creditsCrc,
  };
}

/** The month after `YYYY-MM`. */
export function nextMonthOf(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  return monthNumber === 12
    ? `${year + 1}-01`
    : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
}

/** The month before `YYYY-MM`. */
export function previousMonthOf(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  return monthNumber === 1
    ? `${year - 1}-12`
    : `${year}-${String(monthNumber - 1).padStart(2, "0")}`;
}

/** A statement is due on the 10th of the following month (FR-006). */
export function statementDueOn(month: string): string {
  return `${nextMonthOf(month)}-10`;
}

export type StatementStatus = "sent" | "overdue" | "paid";

/**
 * A statement's status as every screen reads it (spec 039, review of 2026-12-21): unpaid, with a
 * positive total, after its due day in Costa Rica (`today`) is overdue, whether or not the hourly
 * collections tick has marked it yet. The stored status stays the tick's, for the reminders.
 */
export function statementStatusOn(
  statement: { status: StatementStatus; totalCrc: number; dueOn: string },
  today: string,
): StatementStatus {
  if (statement.status === "sent" && statement.totalCrc > 0 && statement.dueOn < today) {
    return "overdue";
  }
  return statement.status;
}

/** The simulated invoicing adapter's reference (FR-005, research D4): visibly simulated. */
export function simulatedInvoiceReference(month: string, sequence: number): string {
  return `SIM-${month.replace("-", "")}-${String(sequence).padStart(6, "0")}`;
}
