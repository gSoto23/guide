import { eq } from "drizzle-orm";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";
import {
  assistantContact,
  assistantInstructionVersion,
  assistantSettings,
} from "./schema/assistant.js";

/**
 * A workspace's assistant settings row with its contacts and current instructions (feature 007
 * research R8, spec 025). The shape matches the domain's `AssistantSettingsRow`, so callers pass it
 * straight to `resolveAssistantSettings`. Works in the system context (worker) and in a request
 * transaction (API, under RLS).
 */
export interface StoredAssistantSettings {
  id: string;
  tone: "casual" | "formal";
  contactsMode: "all" | "selected";
  contactMembershipIds: string[];
  instruction: { versionId: string; text: string } | null;
  instructionCreatedAt: Date | null;
  instructionCreatedBy: string | null;
  version: number;
}

export async function loadAssistantSettings(
  db: Database | Transaction,
  workspaceId: string,
): Promise<StoredAssistantSettings | null> {
  const [row] = await db
    .select({
      id: assistantSettings.id,
      tone: assistantSettings.tone,
      contactsMode: assistantSettings.contactsMode,
      version: assistantSettings.version,
      instructionId: assistantInstructionVersion.id,
      instructionText: assistantInstructionVersion.text,
      instructionCreatedAt: assistantInstructionVersion.createdAt,
      instructionCreatedBy: assistantInstructionVersion.createdBy,
    })
    .from(assistantSettings)
    .leftJoin(
      assistantInstructionVersion,
      eq(assistantInstructionVersion.id, assistantSettings.instructionVersionId),
    )
    .where(eq(assistantSettings.workspaceId, workspaceId))
    .limit(1);
  if (!row) return null;
  const contacts = await db
    .select({ membershipId: assistantContact.membershipId })
    .from(assistantContact)
    .where(eq(assistantContact.settingsId, row.id));
  return {
    id: row.id,
    tone: row.tone,
    contactsMode: row.contactsMode,
    contactMembershipIds: contacts.map((contact) => contact.membershipId),
    instruction:
      row.instructionId && row.instructionText
        ? { versionId: row.instructionId, text: row.instructionText }
        : null,
    instructionCreatedAt: row.instructionCreatedAt,
    instructionCreatedBy: row.instructionCreatedBy,
    version: row.version,
  };
}
