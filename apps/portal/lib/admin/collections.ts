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

/** Today in Costa Rica, `YYYY-MM-DD`: the default payment date. */
export function costaRicaToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(now);
}

/** The month picker: the last `count` closed months, newest first, from Costa Rica's today. */
export function closedMonths(today: string, count = 12): string[] {
  let [year, month] = today.split("-").map(Number) as [number, number];
  const months: string[] = [];
  for (let index = 0; index < count; index += 1) {
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
    months.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return months;
}
