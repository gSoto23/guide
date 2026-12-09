import { describe, expect, it } from "vitest";
import {
  RETIRED_QUEUES,
  RETIRED_QUEUES_UNTIL,
  removeRetiredQueues,
} from "../src/jobs/retired-queues.js";

/** Spec 025 research R5, T081: the retired queues are removed once, through pg-boss's API. */
function fakeBoss(existing: string[]) {
  const queues = new Set(existing);
  const calls: string[] = [];
  return {
    calls,
    boss: {
      unschedule: async (name: string) => {
        calls.push(`unschedule ${name}`);
      },
      getQueue: async (name: string) => {
        calls.push(`getQueue ${name}`);
        return queues.has(name) ? ({ name } as never) : null;
      },
      deleteQueue: async (name: string) => {
        calls.push(`deleteQueue ${name}`);
        queues.delete(name);
      },
    },
  };
}

describe("retired queues (spec 025 research R5)", () => {
  it("lists the eleven queues the simplification retired", () => {
    expect([...RETIRED_QUEUES].sort()).toEqual(
      [
        "chat.quiet-digest",
        "copilot.draft",
        "explore.references",
        "explore.refresh",
        "media.copy",
        "payment.notify",
        "pms.import",
        "pms.listings",
        "pms.refresh",
        "pms.refresh.schedule",
        "pms.revoke",
      ].sort(),
    );
  });

  it("is deleted once every stage has run it (fails after the end date)", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(RETIRED_QUEUES_UNTIL >= today).toBe(true);
  });

  it("unschedules every queue and deletes only the ones that exist", async () => {
    const { boss, calls } = fakeBoss(["copilot.draft", "pms.refresh.schedule"]);
    const removed = await removeRetiredQueues(boss);
    expect(removed).toEqual(["pms.refresh.schedule", "copilot.draft"]);
    for (const name of RETIRED_QUEUES) expect(calls).toContain(`unschedule ${name}`);
    expect(calls.filter((call) => call.startsWith("deleteQueue"))).toEqual([
      "deleteQueue pms.refresh.schedule",
      "deleteQueue copilot.draft",
    ]);
  });

  it("does nothing the second time", async () => {
    const { boss } = fakeBoss(["media.copy"]);
    expect(await removeRetiredQueues(boss)).toEqual(["media.copy"]);
    expect(await removeRetiredQueues(boss)).toEqual([]);
  });
});
