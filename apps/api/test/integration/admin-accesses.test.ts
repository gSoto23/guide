import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { BusinessAccess, BusinessDetail } from "@guidesk/contracts";
import { adminCall, minimalBusiness, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Provider panel accesses (spec 027 T040, FR-026 to FR-028; spec 029 T017): one per email per
 * business, as Dueño or Caja, pending until the first panel visit, blocked while the business is
 * out, removed rather than deleted, and one admin record per change. Fictional businesses and
 * emails.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";

function add(businessId: string, email: string, role: string) {
  return adminCall(ctx, staff, "POST", `/businesses/${businessId}/accesses`, { email, role });
}

async function records(businessId: string) {
  const { rows } = await db.query<{
    action: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  }>(
    `SELECT action, before, after FROM admin_action
      WHERE business_id = $1 AND target_kind = 'access' ORDER BY created_at, id`,
    [businessId],
  );
  return rows;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin accesses (T040)", () => {
  it("adds a lowercased pending access once per business, on any number of businesses", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Soda Mirador");
    const added = await add(businessId, "  Duena.Mirador@Example.com ", "owner");
    expect(added.statusCode, added.body).toBe(201);
    expect(added.json<BusinessAccess>()).toMatchObject({
      email: "duena.mirador@example.com",
      role: "owner",
      status: "pending",
      activatedAt: null,
      lastSeenAt: null,
      blocked: false,
    });
    const again = await add(businessId, "duena.mirador@example.com", "cashier");
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "access_exists" });
    const other = await minimalBusiness(ctx, staff, "Tours Mirador");
    expect((await add(other, "duena.mirador@example.com", "cashier")).statusCode).toBe(201);
    expect((await add(businessId, "no-es-correo", "owner")).statusCode).toBe(422);
    expect((await add(businessId, "caja@example.com", "admin")).statusCode).toBe(422);
  });

  it("changes the role and removes the access, with a record each", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Heladería Arenal");
    const access = (
      await add(businessId, "caja.arenal@example.com", "cashier")
    ).json<BusinessAccess>();
    const changed = await adminCall(
      ctx,
      staff,
      "PATCH",
      `/businesses/${businessId}/accesses/${access.id}`,
      { role: "owner" },
    );
    expect(changed.statusCode, changed.body).toBe(200);
    expect(changed.json<BusinessAccess>()).toMatchObject({ id: access.id, role: "owner" });
    const removed = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${businessId}/accesses/${access.id}`,
    );
    expect(removed.statusCode, removed.body).toBe(204);
    const gone = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${businessId}/accesses/${access.id}`,
    );
    expect(gone.statusCode).toBe(404);
    const detail = (
      await adminCall(ctx, staff, "GET", `/businesses/${businessId}`)
    ).json<BusinessDetail>();
    expect(detail.accesses).toEqual([]);
    const { rows: kept } = await db.query<{ status: string; removed: boolean }>(
      `SELECT status, removed_at IS NOT NULL AS removed FROM business_access WHERE id = $1`,
      [access.id],
    );
    expect(kept).toEqual([{ status: "removed", removed: true }]);
    expect(await records(businessId)).toEqual([
      {
        action: "access.added",
        before: null,
        after: { email: "caja.arenal@example.com", role: "cashier" },
      },
      {
        action: "access.role_changed",
        before: { email: "caja.arenal@example.com", role: "cashier" },
        after: { email: "caja.arenal@example.com", role: "owner" },
      },
      {
        action: "access.removed",
        before: { email: "caja.arenal@example.com", role: "owner" },
        after: null,
      },
    ]);
  });

  it("reopens a removed email as a new pending access with the new role", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Cafetería Tenorio");
    const first = (
      await add(businessId, "caja.tenorio@example.com", "owner")
    ).json<BusinessAccess>();
    await db.query(
      `UPDATE business_access SET status = 'active', activated_at = now(), last_seen_at = now(),
         welcomed_at = now()
        WHERE id = $1`,
      [first.id],
    );
    const listed = (
      await adminCall(ctx, staff, "GET", `/businesses/${businessId}`)
    ).json<BusinessDetail>();
    expect(listed.accesses).toEqual([
      expect.objectContaining({
        id: first.id,
        status: "active",
        activatedAt: expect.any(String),
        lastSeenAt: expect.any(String),
      }),
    ]);
    const removed = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${businessId}/accesses/${first.id}`,
    );
    expect(removed.statusCode, removed.body).toBe(204);
    const reopened = await add(businessId, "caja.tenorio@example.com", "cashier");
    expect(reopened.statusCode, reopened.body).toBe(201);
    // As new: no old activation or visit, and the welcome shows again at the next sign-in.
    expect(reopened.json<BusinessAccess>()).toMatchObject({
      id: first.id,
      role: "cashier",
      status: "pending",
      activatedAt: null,
      lastSeenAt: null,
    });
    const { rows } = await db.query<{ welcomed_at: Date | null }>(
      `SELECT welcomed_at FROM business_access WHERE id = $1`,
      [first.id],
    );
    expect(rows[0]!.welcomed_at).toBeNull();
  });

  it("shows accesses as blocked while the business is out of the network", async () => {
    const businessId = await minimalBusiness(ctx, staff, "Artesanías Volcán");
    await add(businessId, "dueno.volcan@example.com", "owner");
    const out = await adminCall(ctx, staff, "POST", `/businesses/${businessId}/status`, {
      to: "out",
      reason: "Contrato terminado",
      revision: 0,
    });
    expect(out.statusCode, out.body).toBe(200);
    expect(out.json<BusinessDetail>().accesses).toEqual([
      expect.objectContaining({ email: "dueno.volcan@example.com", blocked: true }),
    ]);
    const added = await add(businessId, "caja.volcan@example.com", "cashier");
    expect(added.json<BusinessAccess>()).toMatchObject({ blocked: true });
  });
});
