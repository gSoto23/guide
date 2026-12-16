import { describe, expect, it } from "vitest";
import {
  sectionForAnchor,
  sectionPath,
  settingsGroups,
  settingsSections,
} from "../lib/settings-sections";

/** Spec 036a FR-016 to FR-019: «Ajustes» as a list of section pages. */
describe("settings sections", () => {
  it("lists Plan and Equipo only for the people who manage the workspace", () => {
    expect(settingsSections({ canManage: true })).toEqual([
      "assistant",
      "contacts",
      "plan",
      "members",
      "workspace",
      "account",
      "security",
    ]);
    expect(settingsSections({ canManage: false })).toEqual([
      "assistant",
      "contacts",
      "workspace",
      "account",
      "security",
    ]);
    expect(settingsSections(null)).toEqual(["account", "security"]);
  });

  // Founder, 2026-12-16: the workspace's sections under its name, the person's own under «Tú».
  it("groups them, with no empty group for a person without a workspace", () => {
    expect(settingsGroups({ canManage: false })).toEqual([
      { group: "workspace", sections: ["assistant", "contacts", "workspace"] },
      { group: "you", sections: ["account", "security"] },
    ]);
    expect(settingsGroups(null)).toEqual([{ group: "you", sections: ["account", "security"] }]);
  });

  it("sends the old anchors to their pages", () => {
    expect(sectionForAnchor("#asistente")).toBe("assistant");
    expect(sectionForAnchor("#plan")).toBe("plan");
    expect(sectionForAnchor("#equipo")).toBe("members");
    expect(sectionForAnchor("#espacio")).toBe("workspace");
    expect(sectionForAnchor("")).toBeNull();
    expect(sectionPath("en", "members")).toBe("/en/settings/members");
  });
});
