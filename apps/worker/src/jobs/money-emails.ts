import { formatColones } from "@guidesk/domain";
import { formatDate, toEmailLocale, type EmailLocale } from "@guidesk/emails";
import { sql } from "drizzle-orm";
import type { Database, Transaction } from "@guidesk/db";
import type { EmailMessage } from "@guidesk/integrations";

/** A business owner's address and language (spec 031 research D11): cashiers never get money mail. */
export interface BusinessOwnerRecipient {
  email: string;
  locale: EmailLocale;
}

/**
 * Queues a rendered email. Given the job's transaction, the email job commits or rolls back with
 * it, so a statement or a reminder never exists without its emails (review S3 of PR #97).
 */
export type QueueEmail = (message: EmailMessage, tx?: Database | Transaction) => Promise<void>;

/**
 * Each business's active owner accesses (FR-007), in one query: a pending invite is not an owner
 * yet, and its address may be mistyped. A demo business has none: it never gets money mail (spec
 * 031b FR-019).
 */
export async function businessOwners(
  db: Database | Transaction,
  businessIds: readonly string[],
): Promise<Map<string, BusinessOwnerRecipient[]>> {
  const owners = new Map<string, BusinessOwnerRecipient[]>();
  if (businessIds.length === 0) return owners;
  const { rows } = await db.execute<{
    business_id: string;
    email: string;
    preferred_language: string | null;
  }>(sql`
    SELECT a.business_id, a.email, u.preferred_language
    FROM business_access a
    JOIN business b ON b.id = a.business_id AND NOT b.demo
    LEFT JOIN "user" u ON lower(u.email) = lower(a.email)
    WHERE a.business_id = ANY(${`{${[...new Set(businessIds)].join(",")}}`}::uuid[])
      AND a.role = 'owner' AND a.status = 'active'
    ORDER BY a.business_id, a.email
  `);
  for (const row of rows) {
    owners.set(row.business_id, [
      ...(owners.get(row.business_id) ?? []),
      { email: row.email, locale: toEmailLocale(row.preferred_language) },
    ]);
  }
  return owners;
}

/** «noviembre de 2026», "November 2026". */
export function monthLabel(locale: EmailLocale, month: string): string {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-CR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function money(locale: EmailLocale, crc: number): string {
  return formatColones(crc, locale);
}

export function day(locale: EmailLocale, date: string): string {
  return formatDate(locale, new Date(`${date}T12:00:00Z`));
}
