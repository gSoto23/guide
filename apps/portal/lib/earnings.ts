import type { EarningStatus } from "@guidesk/contracts";
import { closedMonths } from "./money";

/** A host total under this passes to the next payout (spec 031 FR-032). */
export const MIN_PAYOUT_CRC = 5_000;

/** Status pills by meaning (UI plan §5.3): paid is success, passing to the next payout neutral. */
export function earningStatusClass(status: EarningStatus): string {
  if (status === "paid") return "badge badge-success";
  if (status === "rolls_over") return "badge badge-neutral";
  return "badge badge-waiting";
}

/** The month picker: this month and the 11 before it, newest first. */
export function earningsMonths(today: string): string[] {
  return [today.slice(0, 7), ...closedMonths(today, 11)];
}
