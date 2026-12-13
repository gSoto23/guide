import { eq, sql } from "drizzle-orm";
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

/**
 * Where a house's extras requests go (spec 026 FR-024, spec 032a Q6): each of the house's own
 * WhatsApp number and email when set, else the workspace's enabled one.
 */
export async function extrasChannels(
  db: Database,
  workspaceId: string,
  propertyId: string,
): Promise<{ whatsapp: string | null; email: string | null }> {
  const { rows } = await db.execute<{ whatsapp: string | null; email: string | null }>(sql`
    SELECT
      coalesce(
        (SELECT whatsapp_number FROM property_extras_contact
          WHERE property_id = ${propertyId} AND workspace_id = ${workspaceId}),
        (SELECT whatsapp_number FROM workspace_contact
          WHERE workspace_id = ${workspaceId} AND whatsapp_enabled)) AS whatsapp,
      coalesce(
        (SELECT email FROM property_extras_contact
          WHERE property_id = ${propertyId} AND workspace_id = ${workspaceId}),
        (SELECT email FROM workspace_contact
          WHERE workspace_id = ${workspaceId} AND email_enabled)) AS email`);
  return { whatsapp: rows[0]?.whatsapp ?? null, email: rows[0]?.email ?? null };
}
