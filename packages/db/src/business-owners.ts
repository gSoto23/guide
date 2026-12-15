import { sql } from "drizzle-orm";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";

/** An active owner access's address and the language of the account with that address, if any. */
export interface BusinessOwnerAddress {
  email: string;
  preferredLanguage: string | null;
}

/**
 * Each business's active owner accesses (spec 031 FR-007), in one query: a pending invite is not an
 * owner yet, and its address may be mistyped. A demo business has none: it never gets mail (spec
 * 031b FR-019). The worker's money emails and staff's clarification requests (spec 033 FR-023)
 * write to these addresses only.
 */
export async function businessOwnerAddresses(
  db: Database | Transaction,
  businessIds: readonly string[],
): Promise<Map<string, BusinessOwnerAddress[]>> {
  const owners = new Map<string, BusinessOwnerAddress[]>();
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
      { email: row.email, preferredLanguage: row.preferred_language },
    ]);
  }
  return owners;
}
