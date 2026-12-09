import { z } from "zod";
import type { ChatSectionRef, NeedsHostReasonValue } from "./chat.js";

/**
 * The assistant's settings and tests (feature 007 contracts/http-api.md). These routes replace
 * feature 005's `assistant-settings` routes. Spec 025 removed autonomy per topic, quiet hours and
 * the property's own settings: one row per workspace.
 */
export type AssistantTone = "casual" | "formal";

export const INSTRUCTIONS_MAX_LENGTH = 1000;
export const ASSISTANT_TEST_QUESTION_MAX = 2000;

export const contactsSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("all") }).strict(),
  z.object({ mode: z.literal("selected"), memberIds: z.array(z.uuid()).max(200) }).strict(),
]);
export type ContactsSettingValue = z.infer<typeof contactsSchema>;

const groups = {
  tone: z.enum(["casual", "formal"]),
  contacts: contactsSchema,
};

const instructionsInput = z.string().max(5000);

export const workspaceAssistantInputSchema = z
  .object({ version: z.number().int().min(0), ...groups, instructions: instructionsInput })
  .strict();
export type WorkspaceAssistantInput = z.infer<typeof workspaceAssistantInputSchema>;

export interface AssistantGroups {
  tone: AssistantTone;
  contacts: ContactsSettingValue;
}

export interface AssistantInstructions {
  text: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface AssistantMember {
  id: string;
  name: string;
  role: "owner" | "admin" | "agent";
}

export interface WorkspaceAssistant extends AssistantGroups {
  version: number;
  instructions: AssistantInstructions | null;
  members: AssistantMember[];
  canEdit: boolean;
}

export const assistantTestSchema = z
  .object({
    question: z.string().trim().min(1).max(ASSISTANT_TEST_QUESTION_MAX),
    /** The member's screen language: holding replies and pointers come in it. */
    language: z.enum(["es", "en"]).default("es"),
  })
  .strict();
export type AssistantTestBody = z.infer<typeof assistantTestSchema>;

export type AssistantTestOutcome =
  "sent" | "held" | "pointer" | "greeting" | "limited" | "monthly_limited" | "unavailable";

export interface AssistantTest {
  id: string;
  status: "pending" | "done";
  question: string;
  outcome: AssistantTestOutcome | null;
  reason: NeedsHostReasonValue | null;
  topic: string | null;
  answerKind: "grounded" | "general" | "clarify" | null;
  reply: string | null;
  sections: ChatSectionRef[];
  createdAt: string;
}
