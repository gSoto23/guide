import { sql } from "drizzle-orm";
import type { Database } from "./client.js";
import { securityEvent } from "./security-event.js";

/**
 * The founder's staff commands (spec 027 FR-001, research R1): grant or remove the Guidesk staff
 * role by email. No page does this. Each change writes a security event in the same transaction;
 * the admin guard reads the flag on every request, so a removal takes effect at once.
 */
export class StaffAdminError extends Error {
  constructor(
    message: string,
    readonly exitCode: number,
  ) {
    super(message);
  }
}

export interface StaffChange {
  userId: string;
  name: string;
  changed: boolean;
}

export async function setStaff(db: Database, email: string, staff: boolean): Promise<StaffChange> {
  const address = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(address) || address.length > 254) {
    throw new StaffAdminError("--email must be an email address.", 1);
  }
  return db.transaction(async (tx) => {
    const found = await tx.execute<{ id: string; name: string; is_staff: boolean | null }>(sql`
      SELECT id, name, is_staff FROM "user" WHERE lower(email) = ${address} FOR UPDATE`);
    const row = found.rows[0];
    if (!row) throw new StaffAdminError("No account with that email.", 4);
    if ((row.is_staff === true) === staff) {
      return { userId: row.id, name: row.name, changed: false };
    }
    await tx.execute(
      sql`UPDATE "user" SET is_staff = ${staff}, updated_at = now() WHERE id = ${row.id}`,
    );
    await tx.insert(securityEvent).values({
      type: staff ? "staff.granted" : "staff.revoked",
      outcome: "success",
      actorUserId: null,
      targetType: "user",
      targetId: row.id,
      metadata: {},
    });
    return { userId: row.id, name: row.name, changed: true };
  });
}
