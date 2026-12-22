import type { HostPayoutStatus } from "@guidesk/contracts";

/** «Pagos»' three steps (spec 039 drawing 07): the bank list, the bank, then marking them paid. */
export const PAYOUT_STEPS = ["download", "pay", "mark"] as const;

/** A6's status badges (spec 031 FR-031): ready is good news, the rest wait for something. */
export function payoutStatusClass(status: HostPayoutStatus): string {
  if (status === "ready") return "badge badge-success";
  if (status === "rolls_over") return "badge badge-neutral";
  return "badge badge-waiting";
}

/** Saves a downloaded file through a temporary link, as the browser's download would. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
