import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type DbHandle } from "@guidesk/db";
import type { EmailMessage } from "@guidesk/integrations";
import { runSupportSweep } from "../../src/jobs/support-sweep.js";
import { seed, useChatDb, type Seeded } from "./chat-helpers.js";

/**
 * Spec 046 FR-C04, FR-C07: the sweep ends an access at its 60 minutes even when nobody calls the
 * API again, and sends each owner one email per access in which something changed, in their
 * language, with the reason and the houses but nothing about the staff member. Fictional data.
 */
let handle: DbHandle;
let staffId = "";
const STAFF_NAME = "Soporte Ficticio";

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
  staffId = `staff-${randomUUID()}`;
  await handle.db.execute(sql`
    INSERT INTO "user" (id, name, email, is_staff)
    VALUES (${staffId}, ${STAFF_NAME}, ${`${staffId}@example.com`}, true)`);
});

afterAll(async () => {
  await handle.pool.end();
});

function sweep() {
  const emails: EmailMessage[] = [];
  return {
    emails,
    run: () =>
      runSupportSweep({
        db: handle.db,
        queueEmail: async (message) => {
          emails.push(message);
        },
        portalUrl: "http://localhost:3000",
      }),
  };
}

/** An access opened `minutesAgo`, for 60 minutes, optionally ended and with changes. */
async function anAccess(
  s: Seeded,
  options: {
    minutesAgo: number;
    changed: boolean;
    ended?: "exit";
    reason?: string;
    /** Only writes with no house, in these tables. */
    outside?: string[];
  },
): Promise<string> {
  const houses = options.changed && !options.outside;
  const { rows } = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO support_access (staff_user_id, workspace_id, reason, opened_at, expires_at,
      ended_at, end_reason, changed, changed_property_ids, changed_outside)
    VALUES (${staffId}, ${s.workspaceId}, ${options.reason ?? "Ayuda con la guía"},
      now() - make_interval(mins => ${options.minutesAgo}),
      now() - make_interval(mins => ${options.minutesAgo}) + interval '60 minutes',
      ${options.ended ? sql`now()` : null}, ${options.ended ?? null}, ${options.changed},
      ${houses ? sql`ARRAY[${s.propertyId}]::uuid[]` : sql`'{}'::uuid[]`},
      ${`{${(options.outside ?? []).join(",")}}`}::text[])
    RETURNING id`);
  return rows[0]!.id;
}

async function accessRow(id: string) {
  const { rows } = await handle.db.execute<{
    ended_at: string | null;
    expires_at: string;
    end_reason: string | null;
    owner_notified_at: string | null;
  }>(
    sql`SELECT ended_at, expires_at, end_reason, owner_notified_at FROM support_access WHERE id = ${id}`,
  );
  return rows[0]!;
}

describe("support sweep", () => {
  it("ends an access at its 60 minutes and emails the owner once, with nothing about the staff member", async () => {
    const s = await seed();
    const id = await anAccess(s, {
      minutesAgo: 75,
      changed: true,
      reason: "El dueño pidió cambiar el código",
    });
    const first = sweep();
    const report = await first.run();
    expect(report.expired).toBeGreaterThanOrEqual(1);
    expect(report.notified).toBeGreaterThanOrEqual(1);

    const row = await accessRow(id);
    expect(row.end_reason).toBe("expired");
    // Ended at its expiry, not when the sweep ran.
    expect(new Date(row.ended_at!).getTime()).toBe(new Date(row.expires_at).getTime());
    expect(row.owner_notified_at).not.toBeNull();

    const mine = first.emails.filter((email) => email.to === s.ownerEmail);
    expect(mine).toHaveLength(1);
    expect(first.emails.some((email) => email.to === s.agentEmail)).toBe(false);
    const email = mine[0]!;
    expect(email.template).toBe("support.changes");
    expect(email.text).toContain("Casas con cambios: Casa Colibrí.");
    expect(email.text).toContain("El dueño pidió cambiar el código");
    expect(email.text).toContain("/es/settings/security-log");
    for (const part of [email.subject, email.html, email.text]) {
      expect(part).not.toContain(staffId);
      expect(part).not.toContain(STAFF_NAME);
    }

    const { rows: events } = await handle.db.execute<{
      actor_user_id: string | null;
      metadata: unknown;
    }>(sql`
      SELECT actor_user_id, metadata FROM security_event
       WHERE type = 'support.access_ended' AND workspace_id = ${s.workspaceId}`);
    expect(events).toEqual([
      {
        actor_user_id: null,
        metadata: { supportAccessId: id, endReason: "expired", changed: true },
      },
    ]);

    const again = sweep();
    await again.run();
    expect(again.emails.filter((message) => message.to === s.ownerEmail)).toEqual([]);
  });

  it("sends nothing for an access without changes, and leaves an open one alone", async () => {
    const s = await seed();
    const quiet = await anAccess(s, { minutesAgo: 30, changed: false, ended: "exit" });
    const open = await anAccess(s, { minutesAgo: 10, changed: true });
    const run = sweep();
    await run.run();
    expect(run.emails.filter((email) => email.to === s.ownerEmail)).toEqual([]);
    expect((await accessRow(quiet)).owner_notified_at).toBeNull();
    const still = await accessRow(open);
    expect(still.ended_at).toBeNull();
    expect(still.owner_notified_at).toBeNull();
    await handle.db.execute(
      sql`UPDATE support_access SET ended_at = now(), end_reason = 'exit' WHERE id = ${open}`,
    );
  });

  it("writes to an English-speaking owner in English, after «Salir»", async () => {
    const s = await seed();
    await handle.db.execute(
      sql`UPDATE "user" SET preferred_language = 'en' WHERE id = ${s.ownerId}`,
    );
    await anAccess(s, { minutesAgo: 20, changed: true, ended: "exit", reason: "Fix the Wi-Fi" });
    const run = sweep();
    await run.run();
    const mine = run.emails.filter((email) => email.to === s.ownerEmail);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).toContain("/en/settings/security-log");
    expect(mine[0]!.text).toContain("Fix the Wi-Fi");
    expect(mine[0]!.subject).not.toMatch(/soporte/i);
  });

  it("names the shared blocks, and no house, when only a shared block changed", async () => {
    const s = await seed();
    await anAccess(s, { minutesAgo: 15, changed: true, ended: "exit", outside: ["shared_block"] });
    const run = sweep();
    await run.run();
    const mine = run.emails.filter((email) => email.to === s.ownerEmail);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).toContain("Cambios en los bloques compartidos.");
    expect(mine[0]!.text).not.toContain("Casas con cambios");
  });
});
