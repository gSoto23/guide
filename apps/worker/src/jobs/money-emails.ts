import { formatColones } from "@guidesk/domain";
import { formatDate, toEmailLocale, type EmailLocale } from "@guidesk/emails";
import { sql } from "drizzle-orm";
import type { Database } from "@guidesk/db";

/** A business owner's address and language (spec 031 research D11): cashiers never get money mail. */
export interface BusinessOwnerRecipient {
  email: string;
  locale: EmailLocale;
}

export async function businessOwners(
  db: Database,
  businessId: string,
): Promise<BusinessOwnerRecipient[]> {
  const { rows } = await db.execute<{ email: string; preferred_language: string | null }>(sql`
    SELECT a.email, u.preferred_language
    FROM business_access a
    LEFT JOIN "user" u ON lower(u.email) = lower(a.email)
    WHERE a.business_id = ${businessId} AND a.role = 'owner' AND a.status <> 'removed'
    ORDER BY a.email
  `);
  return rows.map((row) => ({ email: row.email, locale: toEmailLocale(row.preferred_language) }));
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
