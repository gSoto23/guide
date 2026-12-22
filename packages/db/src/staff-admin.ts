import { sql } from "drizzle-orm";
import type { Database } from "./client.js";
import { securityEvent } from "./security-event.js";

/**
 * The founder's staff commands (spec 027 FR-001, research R1): grant or remove the Guidesk staff
 * role by email, and (spec 039) set the master administrator, who adds and removes the others on
 * «Usuarios». Each change writes a security event in the same transaction; the admin guard reads
 * the flags on every request, so a change takes effect at once.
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

function emailOption(email: string): string {
  const address = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(address) || address.length > 254) {
    throw new StaffAdminError("--email must be an email address.", 1);
  }
  return address;
}

export async function setStaff(db: Database, email: string, staff: boolean): Promise<StaffChange> {
  const address = emailOption(email);
  return db.transaction(async (tx) => {
    const found = await tx.execute<{
      id: string;
      name: string;
      is_staff: boolean | null;
      is_master: boolean;
    }>(sql`
      SELECT id, name, is_staff, is_master FROM "user" WHERE lower(email) = ${address} FOR UPDATE`);
    const row = found.rows[0];
    if (!row) throw new StaffAdminError("No account with that email.", 4);
    if (!staff && row.is_master) {
      throw new StaffAdminError(
        "That account is the master. Make another account master first.",
        5,
      );
    }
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

/**
 * Spec 039: makes a verified account the master administrator, and staff if it wasn't, and the
 * previous master an ordinary administrator, in one transaction with `staff.master_set` (and
 * `staff.granted` when the role is new). No actor: only the terminal does this.
 */
export async function setMaster(db: Database, email: string): Promise<StaffChange> {
  const address = emailOption(email);
  return db.transaction(async (tx) => {
    const found = await tx.execute<{
      id: string;
      name: string;
      is_staff: boolean | null;
      is_master: boolean;
      email_verified: boolean;
    }>(sql`
      SELECT id, name, is_staff, is_master, email_verified FROM "user"
       WHERE lower(email) = ${address} FOR UPDATE`);
    const row = found.rows[0];
    if (!row) throw new StaffAdminError("No account with that email.", 4);
    if (!row.email_verified) throw new StaffAdminError("That account's email isn't verified.", 6);
    if (row.is_master) return { userId: row.id, name: row.name, changed: false };
    const previous = await tx.execute<{ id: string }>(sql`
      UPDATE "user" SET is_master = false, updated_at = now() WHERE is_master RETURNING id`);
    await tx.execute(sql`
      UPDATE "user" SET is_staff = true, is_master = true, updated_at = now() WHERE id = ${row.id}`);
    if (row.is_staff !== true) {
      await tx.insert(securityEvent).values({
        type: "staff.granted",
        outcome: "success",
        actorUserId: null,
        targetType: "user",
        targetId: row.id,
        metadata: {},
      });
    }
    const previousUserId = previous.rows[0]?.id;
    await tx.insert(securityEvent).values({
      type: "staff.master_set",
      outcome: "success",
      actorUserId: null,
      targetType: "user",
      targetId: row.id,
      metadata: previousUserId ? { previousUserId } : {},
    });
    return { userId: row.id, name: row.name, changed: true };
  });
}
