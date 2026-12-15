import type { StatementDisplay } from "@guidesk/contracts";

/** Status pills by meaning (UI plan §5.3): due waits, overdue is danger, settled is success. */
export function statementDisplayClass(display: StatementDisplay): string {
  if (display === "overdue" || display === "call") return "badge badge-danger";
  if (display === "paid" || display === "guidesk_paid" || display === "settled_zero") {
    return "badge badge-success";
  }
  if (display === "guidesk_pays") return "badge badge-neutral";
  return "badge badge-waiting";
}

/** Rows staff can still act on: record the payment, or record a call. */
export function isUnpaid(display: StatementDisplay): boolean {
  return (
    display === "due" || display === "overdue" || display === "call" || display === "guidesk_pays"
  );
}
