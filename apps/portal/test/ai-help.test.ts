import { describe, expect, it } from "vitest";
import { aiHelpLimit } from "../lib/guide/ai-help";

/** The monthly AI-help cap message (spec 027 FR-037). */
describe("AI-help limit", () => {
  const problem = {
    status: 429,
    code: "ai_help_limit_reached",
    cap: 30,
    renewsAt: "2027-01-01T00:00:00.000Z",
  };

  it("gives the cap and the renewal day in the reader's language, on the 1st", () => {
    expect(aiHelpLimit(problem, "es")).toEqual({ cap: 30, date: "1 de enero" });
    expect(aiHelpLimit(problem, "en")).toEqual({ cap: 30, date: "January 1" });
  });

  it("ignores other problems", () => {
    expect(aiHelpLimit({ status: 429, code: "ai_limit_reached" }, "es")).toBeNull();
    expect(aiHelpLimit(null, "es")).toBeNull();
  });
});
