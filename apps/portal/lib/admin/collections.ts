import type { AdminStatementRow, StatementDisplay } from "@guidesk/contracts";

/**
 * Status pills by meaning (UI plan §5.3): due and «Guidesk le paga» wait, overdue is danger,
 * settled is success (spec 039 drawing 06).
 */
export function statementDisplayClass(display: StatementDisplay): string {
  if (display === "overdue" || display === "call") return "badge badge-danger";
  if (display === "paid" || display === "guidesk_paid" || display === "settled_zero") {
    return "badge badge-success";
  }
  return "badge badge-waiting";
}

/** Rows staff can still act on: record the payment, or record a call. */
export function isUnpaid(display: StatementDisplay): boolean {
  return (
    display === "due" || display === "overdue" || display === "call" || display === "guidesk_pays"
  );
}

/** «Cobros»' chips (spec 039 drawing 06): what a business owes, what is paid, what Guidesk pays. */
export const STATEMENT_FILTERS = ["all", "owed", "paid", "guidesk"] as const;
export type StatementFilter = (typeof STATEMENT_FILTERS)[number];

export function statementGroupOf(display: StatementDisplay): Exclude<StatementFilter, "all"> {
  if (display === "guidesk_pays" || display === "guidesk_paid") return "guidesk";
  if (display === "paid" || display === "settled_zero") return "paid";
  return "owed";
}

export interface CollectionTiles {
  /** What businesses still owe; `late` once a statement is past its day. */
  owed: { amountCrc: number; count: number; late: boolean; dueOn: string | null };
  collected: { amountCrc: number; count: number };
  /** What Guidesk pays the souvenir shops back for redemptions, paid or not yet. */
  guidesk: { amountCrc: number; count: number };
}

/** The three numbers over the table, from the month's statements. */
export function collectionTiles(rows: readonly AdminStatementRow[]): CollectionTiles {
  const owed = rows.filter((row) => statementGroupOf(row.display) === "owed");
  const collected = rows.filter((row) => row.display === "paid");
  const guidesk = rows.filter((row) => statementGroupOf(row.display) === "guidesk");
  const sum = (list: AdminStatementRow[]) => list.reduce((total, row) => total + row.totalCrc, 0);
  return {
    owed: {
      amountCrc: sum(owed),
      count: owed.length,
      late: owed.some((row) => row.display !== "due"),
      dueOn: owed[0]?.dueOn ?? null,
    },
    collected: { amountCrc: sum(collected), count: collected.length },
    // `0 -`, not `-`: with no shop to pay, «Guidesk paga» is ₡0, not -₡0 (spec 039 review).
    guidesk: { amountCrc: 0 - sum(guidesk), count: guidesk.length },
  };
}

/**
 * «Sin dueño con correo» (spec 039 FR-111): only on a month whose reminders are still to go out,
 * due or overdue; never on a paid one, one Guidesk pays, or one past its reminders to a call.
 */
export function missesOwnerEmail(row: Pick<AdminStatementRow, "hasOwnerEmail" | "display">) {
  return !row.hasOwnerEmail && (row.display === "due" || row.display === "overdue");
}
