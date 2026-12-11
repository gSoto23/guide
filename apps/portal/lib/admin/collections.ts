import type { StatementDisplay } from "@guidesk/contracts";

/** Status pills by meaning (C3, UI plan §5.3): waiting for staff, settled, or neutral. */
export function statementDisplayClass(display: StatementDisplay): string {
  if (display === "overdue" || display === "call") return "badge badge-warning-status";
  if (display === "paid" || display === "guidesk_paid" || display === "settled_zero") {
    return "badge badge-success";
  }
  return "badge";
}

/** Rows staff can still act on: record the payment, or record a call. */
export function isUnpaid(display: StatementDisplay): boolean {
  return (
    display === "due" || display === "overdue" || display === "call" || display === "guidesk_pays"
  );
}
