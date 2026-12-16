import { reportAlert } from "@guidesk/observability";

export type AlertFn = (name: string, tags: Record<string, string | number>) => void;

/**
 * The money dead-letter queue's reader (spec 031 FR-010, review S4 of PR #97): a month close or a
 * money tick that failed its last retry lands here, and each one becomes an operations alert.
 * Tags carry the job id, the month and the business or charge id only, never names or amounts.
 */
export function createMoneyDeadLetterHandler(alert: AlertFn = reportAlert) {
  return async (jobs: { id: string; data: unknown }[]): Promise<void> => {
    for (const job of jobs) {
      const data = (job.data ?? {}) as {
        businessId?: unknown;
        month?: unknown;
        chargeId?: unknown;
      };
      alert("money_job_failed", {
        job: job.id,
        ...(typeof data.month === "string" ? { month: data.month } : {}),
        ...(typeof data.businessId === "string" ? { business: data.businessId } : {}),
        // A plan charge (spec 034b).
        ...(typeof data.chargeId === "string" ? { charge: data.chargeId } : {}),
      });
    }
  };
}
