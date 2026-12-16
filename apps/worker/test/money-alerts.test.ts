import { describe, expect, it } from "vitest";
import { createCollectionsTickHandler } from "../src/jobs/collections-tick.js";
import { createMoneyDeadLetterHandler } from "../src/jobs/money-dead-letter.js";

/** Review S4 of PR #97: the FR-010 and FR-040 operations alerts reach someone. */
describe("money alerts", () => {
  it("alerts once per money job that failed its last retry, with ids only", async () => {
    const alerts: [string, Record<string, string | number>][] = [];
    await createMoneyDeadLetterHandler((name, tags) => alerts.push([name, tags]))([
      { id: "job-1", data: { businessId: "b-1", month: "2026-11" } },
      { id: "job-2", data: null },
      // A plan charge (spec 034b).
      { id: "job-3", data: { chargeId: "c-1" } },
    ]);
    expect(alerts).toEqual([
      ["money_job_failed", { job: "job-1", month: "2026-11", business: "b-1" }],
      ["money_job_failed", { job: "job-2" }],
      ["money_job_failed", { job: "job-3", charge: "c-1" }],
    ]);
  });

  it("alerts at 08:00 in Costa Rica while next year's holidays are missing, not every hour", async () => {
    const alerts: [string, Record<string, string | number>][] = [];
    // The tick's database work is skipped: a fake that answers every statement with no rows.
    const db = {
      transaction: async (work: (tx: unknown) => Promise<unknown>) =>
        work({ execute: async () => ({ rows: [] }) }),
    } as never;
    const run = (at: string) =>
      createCollectionsTickHandler({
        db,
        queueEmail: async () => undefined,
        portalUrl: "https://portal.example",
        instructions: { es: "", en: "" },
        now: () => new Date(at),
        alert: (name, tags) => alerts.push([name, tags]),
      })();
    const next = new Date().getUTCFullYear() + 5;
    await run(`${next - 1}-10-02T13:15:00Z`);
    await run(`${next - 1}-10-02T14:15:00Z`);
    await run(`${next - 1}-10-02T15:15:00Z`);
    expect(alerts).toEqual([["money_holidays_missing", { year: next }]]);
  });
});
