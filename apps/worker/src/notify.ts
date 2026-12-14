import { sql } from "drizzle-orm";
import type { Database } from "@guidesk/db";
import { questionReason } from "@guidesk/domain";
import { toEmailLocale, type EmailLocale } from "@guidesk/emails";
import type { EmailMessage } from "@guidesk/integrations";

/** Owners and admins of a workspace, with the language their emails use (contracts/emails.md). */
async function managersOf(
  db: Database,
  workspaceId: string,
): Promise<{ email: string; locale: EmailLocale }[]> {
  const result = await db.execute<{ email: string; preferred_language: string | null }>(sql`
    SELECT u.email, u.preferred_language
    FROM membership m JOIN "user" u ON u.id = m.user_id
    WHERE m.workspace_id = ${workspaceId} AND m.role IN ('owner', 'admin')
  `);
  return result.rows.map((row) => ({
    email: row.email,
    locale: toEmailLocale(row.preferred_language),
  }));
}

/**
 * Sends one email to every owner and admin, each in their language. The rendered message never
 * carries a calendar link, a credential, a code, or a guest name (the templates' contract).
 */
export async function notifyManagers(
  db: Database,
  queueEmail: (message: EmailMessage) => Promise<void>,
  workspaceId: string,
  template: string,
  render: (locale: EmailLocale) => Promise<{ subject: string; html: string; text: string }>,
): Promise<number> {
  const managers = await managersOf(db, workspaceId);
  for (const manager of managers) {
    const rendered = await render(manager.locale);
    await queueEmail({ to: manager.email, ...rendered, template });
  }
  return managers.length;
}

/**
 * Where a "needs the host" alert links (spec 025 research R3, spec 032a): Preguntas for that house
 * when the guide didn't cover the question or the reply cap was reached, the property page for
 * every other reason.
 */
export function needsHostLink(
  portalUrl: string,
  locale: "es" | "en",
  propertyId: string,
  reason: string,
): string {
  const base = portalUrl.replace(/\/$/, "");
  return questionReason(reason)
    ? `${base}/${locale}/questions?propertyId=${propertyId}`
    : `${base}/${locale}/properties/${propertyId}`;
}
