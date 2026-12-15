import { formatColones } from "@guidesk/domain";
import { formatDate, toEmailLocale, type EmailLocale } from "@guidesk/emails";
import { businessOwnerAddresses, type Database, type Transaction } from "@guidesk/db";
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

/** Each business's active owner accesses, in their language (`businessOwnerAddresses`). */
export async function businessOwners(
  db: Database | Transaction,
  businessIds: readonly string[],
): Promise<Map<string, BusinessOwnerRecipient[]>> {
  const owners = new Map<string, BusinessOwnerRecipient[]>();
  for (const [businessId, addresses] of await businessOwnerAddresses(db, businessIds)) {
    owners.set(
      businessId,
      addresses.map((owner) => ({
        email: owner.email,
        locale: toEmailLocale(owner.preferredLanguage),
      })),
    );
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
