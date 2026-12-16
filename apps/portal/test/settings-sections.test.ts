import { describe, expect, it } from "vitest";
import { sectionForAnchor, sectionPath, settingsSections } from "../lib/settings-sections";

/** Spec 036a FR-016 to FR-019: «Ajustes» as a list of section pages. */
describe("settings sections", () => {
  it("lists Plan and Equipo only for the people who manage the workspace", () => {
    expect(settingsSections({ canManage: true })).toEqual([
      "assistant",
      "plan",
      "members",
      "account",
      "security",
    ]);
    expect(settingsSections({ canManage: false })).toEqual(["assistant", "account", "security"]);
    expect(settingsSections(null)).toEqual(["account", "security"]);
  });

  it("sends the old anchors to their pages", () => {
    expect(sectionForAnchor("#asistente")).toBe("assistant");
    expect(sectionForAnchor("#plan")).toBe("plan");
    expect(sectionForAnchor("#equipo")).toBe("members");
    expect(sectionForAnchor("#espacio")).toBeNull();
    expect(sectionForAnchor("")).toBeNull();
    expect(sectionPath("en", "members")).toBe("/en/settings/members");
  });
});
