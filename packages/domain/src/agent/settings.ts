/**
 * The assistant's settings (feature 007 research R1, R8; spec 025): one set per workspace with the
 * tone, the escalation contacts and custom instructions. The API and the worker read settings only
 * through {@link resolveAssistantSettings}, so the screen and the reply job can't disagree. Spec 025
 * removed autonomy per topic, quiet hours and the per-property values.
 */

export const TONES = ["casual", "formal"] as const;
export type Tone = (typeof TONES)[number];

export const CONTACT_MODES = ["all", "selected"] as const;
export type ContactMode = (typeof CONTACT_MODES)[number];

export type ContactsSetting = { mode: "all" } | { mode: "selected"; membershipIds: string[] };

export interface InstructionRef {
  versionId: string;
  text: string;
}

/** The workspace's stored settings (an `assistant_settings` row with its contacts). */
export interface AssistantSettingsRow {
  tone: Tone;
  contactsMode: ContactMode;
  contactMembershipIds: readonly string[];
  instruction: InstructionRef | null;
}

export interface EffectiveAssistantSettings {
  tone: Tone;
  contacts: ContactsSetting;
  instruction: InstructionRef | null;
}

/**
 * The settings that apply: the workspace's row, or the defaults when there is none (casual tone,
 * every member as a contact, no instructions).
 */
export function resolveAssistantSettings(
  row: AssistantSettingsRow | null,
): EffectiveAssistantSettings {
  return {
    tone: row?.tone ?? "casual",
    contacts:
      row && row.contactsMode === "selected"
        ? { mode: "selected", membershipIds: [...row.contactMembershipIds] }
        : { mode: "all" },
    instruction: row?.instruction ?? null,
  };
}
