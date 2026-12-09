import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { BusinessDetail, NetworkImageUpload, NetworkImageView } from "@guidesk/contracts";
import { networkMediaPrefix, networkUploadKey } from "@guidesk/domain";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Staff photos (spec 027 T024, research R11): the presigned form's bounds, six photos per
 * business, `complete` queuing `network-image.process`, signed reads only when ready, order and
 * delete, with their admin records. Fictional data.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";
let businessId = "";

const photo = { contentType: "image/jpeg", size: 200_000 };

async function presign(body: Record<string, unknown>) {
  return adminCall(ctx, staff, "POST", "/images", body);
}

async function markReady(imageId: string) {
  const prefix = networkMediaPrefix(imageId);
  await db.query(
    `UPDATE network_image SET status = 'ready', width = 1200, height = 800, variants = $2 WHERE id = $1`,
    [
      imageId,
      JSON.stringify({
        large: { key: `${prefix}large.webp`, bytes: 1000, contentType: "image/webp" },
        small: { key: `${prefix}small.webp`, bytes: 400, contentType: "image/webp" },
      }),
    ],
  );
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM zone WHERE slug = 'la-fortuna'`);
  const created = await adminCall(ctx, staff, "POST", "/businesses", {
    name: "Café Catarata",
    category: "food",
    zoneId: rows[0]!.id,
    contractSignedOn: null,
    address: null,
    pin: null,
    hours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    links: { instagram: null, tiktok: null, website: null },
    booking: { enabled: false, whatsapp: null, asksTime: true, asksParty: true },
  });
  businessId = created.json<BusinessDetail>().id;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin images (T024)", () => {
  it("refuses other types and files over 10 MB", async () => {
    expect((await presign({ ...photo, contentType: "image/gif" })).statusCode).toBe(422);
    expect((await presign({ ...photo, contentType: "image/heic" })).statusCode).toBe(422);
    expect((await presign({ ...photo, size: 10 * 1024 * 1024 + 1 })).statusCode).toBe(422);
    expect((await presign({ ...photo, size: 0 })).statusCode).toBe(422);
  });

  it("presigns into the network scope, queues processing, and signs reads only when ready", async () => {
    const response = await presign({ ...photo, businessId });
    expect(response.statusCode, response.body).toBe(201);
    const { imageId, upload } = response.json<NetworkImageUpload>();
    expect(upload.url).toEqual(expect.any(String));
    const { rows } = await db.query<{ upload_key: string; position: number; status: string }>(
      `SELECT upload_key, position, status FROM network_image WHERE id = $1`,
      [imageId],
    );
    expect(rows[0]).toEqual({
      upload_key: networkUploadKey(imageId),
      position: 0,
      status: "uploading",
    });

    const completed = await adminCall(ctx, staff, "POST", `/images/${imageId}/complete`);
    expect(completed.statusCode, completed.body).toBe(200);
    expect(completed.json<NetworkImageView>()).toMatchObject({ status: "processing", url: null });
    const job = await db.query(
      `SELECT 1 FROM pgboss.job WHERE name = 'network-image.process' AND data->>'imageId' = $1`,
      [imageId],
    );
    expect(job.rowCount).toBe(1);
    const twice = await adminCall(ctx, staff, "POST", `/images/${imageId}/complete`);
    expect(twice.statusCode).toBe(409);

    await markReady(imageId);
    const ready = (
      await adminCall(ctx, staff, "GET", `/images/${imageId}`)
    ).json<NetworkImageView>();
    expect(ready).toMatchObject({ status: "ready", rejectReason: null });
    expect(ready.url).toContain("large.webp");

    const actions = await db.query<{ action: string }>(
      `SELECT action FROM admin_action WHERE target_id = $1`,
      [imageId],
    );
    expect(actions.rows.map((row) => row.action)).toEqual(["image.added"]);
  });

  it("keeps six photos per business, orders them, and removes one", async () => {
    const existing = (
      await adminCall(ctx, staff, "GET", `/businesses/${businessId}`)
    ).json<BusinessDetail>();
    const ids = existing.photos.map((item) => item.id);
    while (ids.length < 6) {
      ids.push((await presign({ ...photo, businessId })).json<NetworkImageUpload>().imageId);
    }
    const seventh = await presign({ ...photo, businessId });
    expect(seventh.statusCode).toBe(409);
    expect(seventh.json()).toMatchObject({ code: "too_many_images", limit: 6 });

    const reversed = [...ids].reverse();
    const ordered = await adminCall(ctx, staff, "PUT", `/businesses/${businessId}/photos`, {
      order: reversed,
      revision: existing.revision,
    });
    expect(ordered.statusCode, ordered.body).toBe(200);
    const detail = ordered.json<BusinessDetail>();
    expect(detail.photos.map((item) => item.id)).toEqual(reversed);
    expect(detail.photos.map((item) => item.position)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(detail.revision).toBe(existing.revision + 1);

    const mismatch = await adminCall(ctx, staff, "PUT", `/businesses/${businessId}/photos`, {
      order: reversed.slice(1),
      revision: detail.revision,
    });
    expect(mismatch.statusCode).toBe(422);

    const removed = await adminCall(ctx, staff, "DELETE", `/images/${reversed[0]}`);
    expect(removed.statusCode).toBe(204);
    expect((await adminCall(ctx, staff, "GET", `/images/${reversed[0]}`)).statusCode).toBe(404);
    const actions = await db.query<{ action: string; business_id: string }>(
      `SELECT action, business_id FROM admin_action WHERE target_id = $1 ORDER BY created_at`,
      [reversed[0]],
    );
    expect(actions.rows).toEqual([
      { action: "image.added", business_id: businessId },
      { action: "image.removed", business_id: businessId },
    ]);
    const replacement = await presign({ ...photo, businessId });
    expect(replacement.statusCode).toBe(201);
  });

  it("presigns a souvenir image with no business", async () => {
    const response = await presign(photo);
    expect(response.statusCode).toBe(201);
    const { imageId } = response.json<NetworkImageUpload>();
    const { rows } = await db.query<{ business_id: string | null; position: number | null }>(
      `SELECT business_id, position FROM network_image WHERE id = $1`,
      [imageId],
    );
    expect(rows[0]).toEqual({ business_id: null, position: null });
  });
});
