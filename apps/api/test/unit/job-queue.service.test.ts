import { describe, expect, it } from "vitest";
import { JobQueue, type JobBoss } from "../../src/jobs/job-queue.service.js";

/** A fake pg-boss that records the queues it creates and the jobs it is sent. */
function fakeBoss() {
  const sent: { queue: string; data: object; options: unknown }[] = [];
  const created: string[] = [];
  const options: Record<string, unknown> = {};
  const boss: JobBoss = {
    createQueue: async (name, queueOptions) => {
      created.push(name);
      options[name] = queueOptions;
    },
    send: async (queue, data, options) => {
      sent.push({ queue, data, options });
      return `job-${sent.length}`;
    },
  };
  return { boss, sent, created, options };
}

describe("JobQueue (T027)", () => {
  it("creates a money queue after its dead-letter queue, with both options (D-07)", async () => {
    const { boss, created, options } = fakeBoss();
    await new JobQueue(boss).send("statement.close", { businessId: "b1", month: "2026-11" });
    expect(created).toEqual(["money.dead-letter", "statement.close"]);
    expect(options["statement.close"]).toEqual({
      policy: "stately",
      deadLetter: "money.dead-letter",
    });
  });

  it("creates each queue once and sends jobs with their options", async () => {
    const { boss, sent, created } = fakeBoss();
    const queue = new JobQueue(boss);
    await queue.send("calendar.refresh", { feedId: "f1" }, { priority: 10, singletonKey: "f1" });
    await queue.send("calendar.refresh", { feedId: "f2" });
    expect(created).toEqual(["calendar.refresh"]);
    expect(sent[0]).toEqual({
      queue: "calendar.refresh",
      data: { feedId: "f1" },
      options: { priority: 10, singletonKey: "f1" },
    });
  });
});
