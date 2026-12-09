import { eq } from "drizzle-orm";
import type { GuestGuide } from "@guidesk/contracts";
import { workspaceContact, type Database } from "@guidesk/db";

/**
 * The host's contact as guests see it (spec 026 FR-011, FR-015, FR-024): the enabled WhatsApp
 * number and email, and the urgent phone, which falls back to the WhatsApp number.
 */
export async function hostContact(
  db: Database,
  workspaceId: string,
): Promise<GuestGuide["contact"]> {
  const [row] = await db
    .select()
    .from(workspaceContact)
    .where(eq(workspaceContact.workspaceId, workspaceId))
    .limit(1);
  if (!row) return { whatsapp: null, email: null, urgentPhone: null };
  return {
    whatsapp: row.whatsappEnabled ? row.whatsappNumber : null,
    email: row.emailEnabled ? row.email : null,
    urgentPhone: row.urgentPhone ?? row.whatsappNumber,
  };
}
