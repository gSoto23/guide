import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import type { BusinessAccess, BusinessAccessAdded } from "@guidesk/contracts";
import { AdminLogService } from "../../src/admin/admin-log.service.js";
import { adminCall, minimalBusiness, staffAccount } from "./admin-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * The business access email (spec 045 US4, FR-D01 to FR-D07): adding or reopening an access emails
 * the address the way in, once the change has committed; «Reenviar correo» sends it again while the
 * access is pending; limits per address, per staff member and per access; ids only in the admin
 * log. Fictional businesses and example.com addresses.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";

const TEMPLATE = "network.access_invitation";

function add(cookie: string, businessId: string, email: string, role = "cashier") {
  return adminCall(ctx, cookie, "POST", `/businesses/${businessId}/accesses`, { email, role });
}

function resend(cookie: string, businessId: string, accessId: string) {
  return adminCall(ctx, cookie, "POST", `/businesses/${businessId}/accesses/${accessId}/resend`);
}

/** The access emails queued for an address, oldest first. */
async function mails(email: string) {
  const { rows } = await db.query<{ subject: string; text: string; html: string }>(
    `SELECT data->>'subject' AS subject, data->>'text' AS text, data->>'html' AS html
       FROM pgboss.job
      WHERE name = 'email.send' AND data->>'template' = $1 AND data->>'to' = $2
      ORDER BY created_on`,
    [TEMPLATE, email],
  );
  return rows;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the business access email (spec 045)", () => {
  it("emails a new access the way in, in Spanish, with no token, and says so", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Soda La Ceiba");
    const email = uniqueEmail("caja");
    const added = await add(staff, businessId, email);
    expect(added.statusCode, added.body).toBe(201);
    expect(added.json<BusinessAccessAdded>()).toMatchObject({ email, emailSent: true });
    const [mail, ...more] = await mails(email);
    expect(more).toEqual([]);
    expect(mail!.subject).toBe("Ya puedes entrar al panel de Soda La Ceiba");
    expect(mail!.text).toContain("Te agregaron con el rol de Caja.");
    // The sign-in page and nothing else: the email match stays the access rule.
    expect(mail!.html.match(/href="[^"]*"/g)).toEqual([`href="${PORTAL_URL}/es/provider/sign-in"`]);
  });

  it("writes in the address's saved language, and answers staff the same either way", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Tours Arenal");
    const known = uniqueEmail("duena");
    await signIn(ctx, known);
    await db.query(`UPDATE "user" SET preferred_language = 'en' WHERE email = $1`, [known]);
    const unknown = uniqueEmail("nueva");
    const withAccount = (await add(staff, businessId, known, "owner")).json<BusinessAccessAdded>();
    const without = (await add(staff, businessId, unknown, "owner")).json<BusinessAccessAdded>();
    const shape = ({ id: _id, email: _email, ...rest }: BusinessAccessAdded) => rest;
    expect(shape(withAccount)).toEqual(shape(without));
    const [english] = await mails(known);
    expect(english!.subject).toBe("You can now sign in to the Tours Arenal panel");
    expect(english!.text).toContain("You can see the whole business panel.");
    expect(english!.html).toContain(`href="${PORTAL_URL}/en/provider/sign-in"`);
    const [spanish] = await mails(unknown);
    expect(spanish!.text).toContain(
      "Te agregaron con el rol de Dueño. Puedes ver todo el panel del comercio.",
    );
  });

  it("emails a reopened access, never a role change or a removal", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Heladería Tenorio");
    const email = uniqueEmail("caja");
    const access = (await add(staff, businessId, email)).json<BusinessAccess>();
    const url = `/businesses/${businessId}/accesses/${access.id}`;
    expect((await adminCall(ctx, staff, "PATCH", url, { role: "owner" })).statusCode).toBe(200);
    expect((await adminCall(ctx, staff, "DELETE", url)).statusCode).toBe(204);
    expect(await mails(email)).toHaveLength(1);
    const reopened = await add(staff, businessId, email);
    expect(reopened.json<BusinessAccessAdded>()).toMatchObject({ id: access.id, emailSent: true });
    expect(await mails(email)).toHaveLength(2);
  });

  it("sends nothing for a business out of the network", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Artesanías Volcán");
    const out = await adminCall(ctx, staff, "POST", `/businesses/${businessId}/status`, {
      to: "out",
      reason: "Contrato terminado",
      revision: 0,
    });
    expect(out.statusCode, out.body).toBe(200);
    const email = uniqueEmail("caja");
    const added = await add(staff, businessId, email);
    expect(added.json<BusinessAccessAdded>()).toMatchObject({ blocked: true, emailSent: false });
    const resent = await resend(staff, businessId, added.json<BusinessAccess>().id);
    expect(resent.statusCode).toBe(409);
    expect(resent.json()).toMatchObject({ code: "access_not_pending" });
    expect(await mails(email)).toEqual([]);
  });

  it("sends nothing when the add rolls back", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Café Rollback");
    const email = uniqueEmail("caja");
    vi.spyOn(ctx.app.get(AdminLogService), "record").mockRejectedValueOnce(new Error("log down"));
    expect((await add(staff, businessId, email)).statusCode).toBe(500);
    const { rows } = await db.query(`SELECT 1 FROM business_access WHERE email = $1`, [email]);
    expect(rows).toEqual([]);
    expect(await mails(email)).toEqual([]);
  });

  it("resends while pending, with ids only in the admin log, three times a day", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Soda Mirador");
    const email = uniqueEmail("caja");
    const access = (await add(staff, businessId, email)).json<BusinessAccess>();
    for (let time = 0; time < 3; time += 1) {
      const resent = await resend(staff, businessId, access.id);
      expect(resent.statusCode, resent.body).toBe(204);
    }
    expect(await mails(email)).toHaveLength(4);
    const limited = await resend(staff, businessId, access.id);
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ code: "rate_limited" });
    expect(await mails(email)).toHaveLength(4);
    const { rows } = await db.query<{ action: string; row: string }>(
      `SELECT action, row_to_json(admin_action)::text AS row FROM admin_action
        WHERE business_id = $1 AND target_kind = 'access' ORDER BY created_at, id`,
      [businessId],
    );
    expect(rows.map((record) => record.action)).toEqual([
      "access.added",
      "access.email_resent",
      "access.email_resent",
      "access.email_resent",
    ]);
    for (const record of rows) expect(record.row).not.toContain("@");
    // The business history names it.
    const detail = await adminCall(ctx, staff, "GET", `/businesses/${businessId}`);
    expect(detail.json<{ history: { action: string }[] }>().history).toEqual(
      expect.arrayContaining([expect.objectContaining({ action: "access.email_resent" })]),
    );
  });

  it("refuses an active or removed access, and another business's", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Tours Cerro");
    const active = (await add(staff, businessId, uniqueEmail("activa"))).json<BusinessAccess>();
    await db.query(
      `UPDATE business_access SET status = 'active', activated_at = now() WHERE id = $1`,
      [active.id],
    );
    const removed = (await add(staff, businessId, uniqueEmail("quitada"))).json<BusinessAccess>();
    await adminCall(ctx, staff, "DELETE", `/businesses/${businessId}/accesses/${removed.id}`);
    for (const id of [active.id, removed.id]) {
      const refused = await resend(staff, businessId, id);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ code: "access_not_pending" });
    }
    const other = await minimalBusiness(ctx, staff, "Soda Otra");
    const elsewhere = (await add(staff, other, uniqueEmail("otra"))).json<BusinessAccess>();
    expect((await resend(staff, businessId, elsewhere.id)).statusCode).toBe(404);
  });

  it("stops the email, never the add, past five a day to one address", async () => {
    const own = (await staffAccount(ctx, db, { passkey: true })).cookie;
    const email = uniqueEmail("muchos");
    for (let business = 0; business < 5; business += 1) {
      const businessId = await minimalBusiness(ctx, own, `Comercio ${business + 1}`);
      expect((await add(own, businessId, email)).json<BusinessAccessAdded>().emailSent).toBe(true);
    }
    const sixth = await minimalBusiness(ctx, own, "Comercio 6");
    const added = await add(own, sixth, email);
    expect(added.statusCode).toBe(201);
    expect(added.json<BusinessAccessAdded>().emailSent).toBe(false);
    expect(await mails(email)).toHaveLength(5);
    const limited = await resend(own, sixth, added.json<BusinessAccess>().id);
    expect(limited.statusCode).toBe(429);
  });

  it("stops the email past twenty an hour from one staff member", async () => {
    const own = (await staffAccount(ctx, db, { passkey: true })).cookie;
    const businessId = await minimalBusiness(ctx, own, "Mercado Grande");
    const sent: boolean[] = [];
    for (let person = 0; person < 21; person += 1) {
      const added = await add(own, businessId, uniqueEmail(`persona${person}`));
      expect(added.statusCode).toBe(201);
      sent.push(added.json<BusinessAccessAdded>().emailSent);
    }
    expect(sent.slice(0, 20).every(Boolean)).toBe(true);
    expect(sent[20]).toBe(false);
    // Another staff member still sends.
    const fresh = await add(staff, businessId, uniqueEmail("otra-persona"));
    expect(fresh.json<BusinessAccessAdded>().emailSent).toBe(true);
  });
});
