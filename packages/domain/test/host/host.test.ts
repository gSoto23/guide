import { describe, expect, it } from "vitest";
import {
  dayWindow,
  firstName,
  firstSteps,
  guidesToFinish,
  guideState,
  homeTasks,
  questionReason,
} from "../../src/host/index.js";

describe("guideState (spec 032a FR-010)", () => {
  it("reads published, else the completeness", () => {
    expect(guideState({ status: "published", completeness: 92 })).toEqual({ kind: "published" });
    expect(guideState({ status: "draft", completeness: 60 })).toEqual({
      kind: "unfinished",
      completeness: 60,
    });
    expect(guideState({ status: "unpublished", completeness: 100 })).toEqual({
      kind: "unfinished",
      completeness: 100,
    });
    expect(guideState(null)).toEqual({ kind: "unfinished", completeness: 0 });
  });
});

describe("questionReason (FR-021)", () => {
  it("maps the two unanswered reasons and nothing else", () => {
    expect(questionReason("not_confident")).toBe("no_info");
    expect(questionReason("monthly_limit")).toBe("reply_cap");
    for (const other of ["emergency", "limit", "toString", "", null, undefined]) {
      expect(questionReason(other)).toBeNull();
    }
  });
});

describe("firstSteps (FR-009)", () => {
  const facts = { property: true, guide: true, calendar: false, share: false, payout: false };
  it("lists five steps with the payout step, four without", () => {
    expect(firstSteps(facts, true).map((s) => s.key)).toEqual([
      "property",
      "guide",
      "calendar",
      "share",
      "payout",
    ]);
    expect(firstSteps(facts, false)).toEqual([
      { key: "property", done: true },
      { key: "guide", done: true },
      { key: "calendar", done: false },
      { key: "share", done: false },
    ]);
  });
});

describe("dayWindow (FR-007)", () => {
  it("follows the house's zone across midnight and month ends", () => {
    // 05:30 UTC on 1 Dec is still 30 Nov in Costa Rica (UTC−6).
    const now = new Date("2026-12-01T05:30:00Z");
    expect(dayWindow("America/Costa_Rica", now)).toEqual({
      today: "2026-11-30",
      tomorrow: "2026-12-01",
    });
    expect(dayWindow("UTC", now)).toEqual({ today: "2026-12-01", tomorrow: "2026-12-02" });
    expect(dayWindow("UTC", new Date("2026-12-31T12:00:00Z"))).toEqual({
      today: "2026-12-31",
      tomorrow: "2027-01-01",
    });
  });
});

describe("firstName (spec 038 FR-016)", () => {
  it("keeps the first word, and null when there is none", () => {
    expect(firstName("Sofía Quesada Rojas")).toBe("Sofía");
    expect(firstName("  Lucas ")).toBe("Lucas");
    expect(firstName("   ")).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});

describe("homeTasks (spec 038 FR-013, FR-014)", () => {
  const none = { requests: null, questions: [], pendingQuestions: 0, guides: [], payout: false };
  const question = (id: string, count: number) => ({ id, count });

  it("keeps the order and leaves nothing out below five", () => {
    expect(homeTasks(none)).toEqual({
      requests: null,
      questions: [],
      guides: [],
      payout: false,
      rest: { questions: 0, guides: 0, payout: false },
    });
    expect(
      homeTasks({
        requests: { count: 3 },
        questions: [question("a", 12)],
        pendingQuestions: 12,
        guides: ["g1", "g2"],
        payout: true,
      }),
    ).toMatchObject({
      guides: ["g1", "g2"],
      payout: true,
      rest: { questions: 0, guides: 0, payout: false },
    });
  });

  it("shows five at most, two questions at most, and counts what is left out", () => {
    expect(
      homeTasks({
        requests: { count: 3 },
        questions: [question("a", 12), question("b", 7), question("c", 2)],
        // One more question whose text has expired: it never takes a row.
        pendingQuestions: 22,
        guides: ["g1", "g2", "g3"],
        payout: true,
      }),
    ).toEqual({
      requests: { count: 3 },
      questions: [question("a", 12), question("b", 7)],
      guides: ["g1", "g2"],
      payout: false,
      rest: { questions: 3, guides: 1, payout: true },
    });
  });
});

describe("guidesToFinish (spec 038 FR-015)", () => {
  it("lists the unpublished first, then the least complete, and no complete guide", () => {
    const guide = (id: string, published: boolean, completeness: number) => ({
      id,
      published,
      completeness,
    });
    expect(
      guidesToFinish([
        guide("done", true, 100),
        guide("b", true, 66),
        guide("a", true, 49),
        guide("ready", false, 100),
        guide("new", false, 10),
      ]).map(({ id }) => id),
    ).toEqual(["new", "ready", "a", "b"]);
  });
});
