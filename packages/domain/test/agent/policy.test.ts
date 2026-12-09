import { describe, expect, it } from "vitest";
import {
  decideAfterAnswer,
  decideBeforeAnswer,
  NEEDS_HOST_REASONS,
  pointerSectionKind,
  type Classification,
} from "../../src/agent/policy.js";

const base: Classification = {
  language: "en",
  topic: "checkout",
  escalation: "none",
  sentiment: "neutral",
  injection: false,
};

describe("policy before the answer (feature 005 research R5)", () => {
  it("holds every mandatory escalation, with the emergency card for emergencies", () => {
    expect(decideBeforeAnswer({ ...base, escalation: "emergency" }, false)).toEqual({
      kind: "hold",
      reason: "emergency",
      emergency: true,
    });
    for (const escalation of [
      "malfunction",
      "complaint",
      "money",
      "reservation_change",
      "legal",
    ] as const) {
      expect(decideBeforeAnswer({ ...base, escalation }, false)).toEqual({
        kind: "hold",
        reason: escalation,
        emergency: false,
      });
    }
  });

  it("treats very negative sentiment as a complaint, even under budget", () => {
    expect(decideBeforeAnswer({ ...base, sentiment: "very_negative" }, true)).toMatchObject({
      kind: "hold",
      reason: "complaint",
    });
  });

  it("points to the section for sensitive requests without spending the budget", () => {
    expect(decideBeforeAnswer({ ...base, escalation: "sensitive_request" }, true)).toEqual({
      kind: "pointer",
    });
    expect(pointerSectionKind("wifi")).toBe("wifi");
    expect(pointerSectionKind("arrival")).toBe("arrival");
    expect(pointerSectionKind("other")).toBe("arrival");
  });

  it("holds when over budget, greets greetings, and otherwise answers", () => {
    expect(decideBeforeAnswer(base, true)).toEqual({
      kind: "hold",
      reason: "limit",
      emergency: false,
    });
    expect(decideBeforeAnswer({ ...base, topic: "greeting" }, false)).toEqual({ kind: "greeting" });
    expect(decideBeforeAnswer(base, false)).toEqual({ kind: "answer" });
  });
});

describe("policy after the answer in the single mode (spec 025 research R1)", () => {
  const sure = { answerable: true, needsHost: false } as const;

  it("sends answers the guide covers when the checks pass", () => {
    for (const kind of [undefined, "grounded", "general", "clarify"] as const) {
      expect(decideAfterAnswer({ ...sure, kind }, true)).toEqual({ kind: "send" });
    }
  });

  it("hands off when the guide does not cover the question or the host is needed", () => {
    for (const kind of ["grounded", "general", "clarify"] as const) {
      expect(decideAfterAnswer({ answerable: false, needsHost: false, kind }, true)).toEqual({
        kind: "hold",
        reason: "not_confident",
      });
      expect(decideAfterAnswer({ answerable: true, needsHost: true, kind }, true)).toEqual({
        kind: "hold",
        reason: "not_confident",
      });
    }
  });

  it("never asks two clarifying questions in a row", () => {
    expect(decideAfterAnswer({ ...sure, kind: "clarify" }, true, true)).toEqual({
      kind: "hold",
      reason: "not_confident",
    });
    expect(decideAfterAnswer({ ...sure, kind: "grounded" }, true, true)).toEqual({ kind: "send" });
  });

  it("hands off when a check fails", () => {
    for (const kind of ["grounded", "general", "clarify"] as const) {
      expect(decideAfterAnswer({ ...sure, kind }, false)).toEqual({
        kind: "hold",
        reason: "check_failed",
      });
    }
  });

  it("has no draft or take-over reasons", () => {
    expect(NEEDS_HOST_REASONS).not.toContain("draft_ready");
    expect(NEEDS_HOST_REASONS).not.toContain("taken_over");
  });
});
