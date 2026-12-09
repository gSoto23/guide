import { describe, expect, it } from "vitest";
import { resolveAssistantSettings, type AssistantSettingsRow } from "../../src/agent/settings.js";

const row = (patch: Partial<AssistantSettingsRow> = {}): AssistantSettingsRow => ({
  tone: "casual",
  contactsMode: "all",
  contactMembershipIds: [],
  instruction: null,
  ...patch,
});

describe("assistant settings (feature 007, spec 025)", () => {
  it("uses the defaults when the workspace has no row", () => {
    expect(resolveAssistantSettings(null)).toEqual({
      tone: "casual",
      contacts: { mode: "all" },
      instruction: null,
    });
  });

  it("reads the workspace's tone, contacts and instructions", () => {
    const settings = resolveAssistantSettings(
      row({
        tone: "formal",
        contactsMode: "selected",
        contactMembershipIds: ["m1", "m2"],
        instruction: { versionId: "v1", text: "Speak warmly." },
      }),
    );
    expect(settings).toEqual({
      tone: "formal",
      contacts: { mode: "selected", membershipIds: ["m1", "m2"] },
      instruction: { versionId: "v1", text: "Speak warmly." },
    });
  });

  it("notifies everyone when the mode is all, whatever members are stored", () => {
    expect(
      resolveAssistantSettings(row({ contactsMode: "all", contactMembershipIds: ["m1"] })).contacts,
    ).toEqual({ mode: "all" });
  });
});
