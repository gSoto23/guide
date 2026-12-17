import { describe, expect, it, vi } from "vitest";
import type { HostQuestionGroupPage } from "@guidesk/contracts";
import { groupsUpTo } from "../lib/question-groups";

/** `total` pages with one question each: page 3 holds `q3`. */
const pages = (total: number) =>
  vi.fn(async (cursor?: string): Promise<HostQuestionGroupPage> => {
    const number = cursor ? Number(cursor) : 1;
    return {
      groups: [
        {
          key: `q${number}`,
          text: `¿Pregunta ${number}?`,
          reason: "no_info",
          count: 1,
          houses: [],
          latestAt: "2026-12-16T12:00:00.000Z",
          traceIds: [`q${number}`],
        },
      ],
      counts: { pending: total },
      next: number < total ? String(number + 1) : null,
    };
  });

const shown = (page: HostQuestionGroupPage) => page.groups.map((group) => group.key);

describe("groupsUpTo (spec 038 FR-013)", () => {
  it("loads one page when nothing was asked for, or when it is already there", async () => {
    for (const asked of [null, "q1"]) {
      const load = pages(4);
      expect(shown(await groupsUpTo(asked, load))).toEqual(["q1"]);
      expect(load).toHaveBeenCalledTimes(1);
    }
  });

  it("goes on to the question asked for, and «Ver más» continues after it", async () => {
    const page = await groupsUpTo("q3", pages(5));
    expect(shown(page)).toEqual(["q1", "q2", "q3"]);
    expect(page.next).toBe("4");
  });

  it("stops at the end, or after ten pages, when it isn't there", async () => {
    expect(shown(await groupsUpTo("answered", pages(3)))).toEqual(["q1", "q2", "q3"]);
    const load = pages(40);
    await groupsUpTo("answered", load);
    expect(load).toHaveBeenCalledTimes(10);
  });
});
