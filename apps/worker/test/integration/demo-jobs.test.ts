import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  booking,
  createDb,
  invoicePhoto,
  mediaObject,
  networkImage,
  stay,
  upload,
  type DbHandle,
} from "@guidesk/db";
import { addDays, invoiceUploadKey, networkMediaPrefix, networkUploadKey } from "@guidesk/domain";
import {
  InProcessSandbox,
  LocalMediaStorage,
  LocalObjectStorage,
  type EmailMessage,
} from "@guidesk/integrations";
import { createFileProcessor, TesseractRecognizer } from "@guidesk/sandbox/in-process";
import { runBookingTick } from "../../src/jobs/booking-tick.js";
import { runCollectionsTick } from "../../src/jobs/collections-tick.js";
import { runMediaProcess } from "../../src/jobs/media-process.js";
import { businessOwners } from "../../src/jobs/money-emails.js";
import { runNetworkImageProcess } from "../../src/jobs/network-image-process.js";
import {
  runStatementClose,
  runStatementCloseTick,
  type StatementCloseJob,
} from "../../src/jobs/statement-close.js";
import { seed, useChatDb } from "./chat-helpers.js";

/**
 * Spec 031b US3 (T021, FR-016, FR-017, FR-019, FR-020): the monthly close, the collections tick, money mail and the booking
 * tick leave the demo network alone. A demo business is never billed or reminded, its owners get
 * no money mail, and its bookings keep the state the demo gave them. Fictional data.
 */
let handle: DbHandle;
let sent: EmailMessage[] = [];
let shopId = "";
let ownerEmail = "";
let accessId = "";
let offerId = "";
let workspaceId = "";
let propertyId = "";

/** 1 December 2026, 03:00 in Costa Rica: November can close. */
const DEC_1 = new Date("2026-12-01T09:00:00Z");

function deps(now: Date) {
  return {
    db: handle.db,
    queueEmail: async (message: EmailMessage) => void sent.push(message),
    portalUrl: "https://portal.example",
    instructions: { es: "Instrucciones de prueba", en: "Test instructions" },
    now: () => now,
  };
}

async function aCode(): Promise<{ id: string; code: string }> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(
    new Date(),
  );
  const [created] = await handle.db
    .insert(stay)
    .values({
      workspaceId,
      propertyId,
      source: "manual",
      checkInDate: addDays(today, -1),
      checkoutDate: addDays(today, 3),
      channel: "Direct",
    })
    .returning({ id: stay.id });
  const codes = await handle.db.execute<{ id: string; code: string; demo: boolean }>(
    sql`SELECT id, code, demo FROM benefit_code WHERE stay_id = ${created!.id}`,
  );
  expect(codes.rows[0]!.demo).toBe(true);
  return codes.rows[0]!;
}

/** A November purchase at the demo business, with its own day as received. */
async function aNovemberPurchase(totalCrc: number): Promise<string> {
  const code = await aCode();
  const validation = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
      code, result, offer_id)
    VALUES (${shopId}, ${accessId}, ${code.id}, ${workspaceId}, ${code.code}, 'valid', ${offerId})
    RETURNING id`);
  const validationId = validation.rows[0]!.id;
  const photoId = randomUUID();
  await handle.db.insert(invoicePhoto).values({
    id: photoId,
    businessId: shopId,
    validationId,
    businessAccessId: accessId,
    declaredType: "image/jpeg",
    declaredSize: 100,
    uploadKey: invoiceUploadKey(shopId, photoId),
  });
  const purchase = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
      latitude, longitude, accuracy_m, device_time, registered_by)
    VALUES (${shopId}, ${validationId}, gen_random_uuid(), ${totalCrc}, ${photoId}, 9.64, -85.16,
      10, now(), ${accessId})
    RETURNING id`);
  const id = purchase.rows[0]!.id;
  const madeAt = new Date("2026-11-10T18:00:00Z");
  await handle.db.execute(
    sql`UPDATE purchase SET device_time = ${madeAt}, received_at = ${madeAt} WHERE id = ${id}`,
  );
  return id;
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
  const seeded = await seed({ timeZone: "America/Costa_Rica" });
  workspaceId = seeded.workspaceId;
  propertyId = seeded.propertyId;
  // A demo workspace (its codes are demo codes) with a house in Costa Rica.
  await handle.db.execute(sql`UPDATE workspace SET demo = true WHERE id = ${workspaceId}`);
  await handle.db.execute(sql`
    UPDATE property SET country = 'CR', time_zone = 'America/Costa_Rica', latitude = 9.64,
      longitude = -85.16
    WHERE id = ${propertyId}`);
  const created = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO business (name, category, demo, booking_enabled)
    VALUES ('Soda Demo de Prueba', 'food', true, true) RETURNING id`);
  shopId = created.rows[0]!.id;
  const offer = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
      host_commission_bp, condition_es, condition_en, valid_from)
    VALUES (${shopId}, 1000, 700, 500, 'En el local', 'In store', now() - interval '90 days')
    RETURNING id`);
  offerId = offer.rows[0]!.id;
  ownerEmail = `dueno-demo-${randomUUID()}@example.com`;
  const access = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO business_access (business_id, email, role, status, activated_at)
    VALUES (${shopId}, ${ownerEmail}, 'owner', 'active', now()) RETURNING id`);
  accessId = access.rows[0]!.id;
});

afterAll(async () => {
  await handle.pool.end();
});

describe("jobs skip the demo network (spec 031b T021)", () => {
  it("the month close neither queues nor issues a demo business's statement", async () => {
    await aNovemberPurchase(20_000);
    const queued: StatementCloseJob[] = [];
    await runStatementCloseTick({
      db: handle.db,
      enqueue: async (job) => void queued.push(job),
      now: () => DEC_1,
    });
    expect(queued.map((job) => job.businessId)).not.toContain(shopId);
    sent = [];
    expect(await runStatementClose(deps(DEC_1), { businessId: shopId, month: "2026-11" })).toBe(
      "empty",
    );
    const statements = await handle.db.execute(
      sql`SELECT id FROM business_statement WHERE business_id = ${shopId}`,
    );
    expect(statements.rows).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("collections leave a demo statement as the demo made it, with no reminder", async () => {
    const inserted = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
        commission_crc, credits_crc, total_crc, invoice_reference, status, due_on)
      VALUES (${shopId}, '2026-10', 1, 20000, 2400, 0, 2400, 'DEMO-202610-000001', 'sent',
        '2026-11-10')
      RETURNING id`);
    const id = inserted.rows[0]!.id;
    sent = [];
    const report = await runCollectionsTick(deps(new Date("2026-12-14T16:00:00Z")));
    const after = await handle.db.execute<{ status: string; reminder_1_at: Date | null }>(
      sql`SELECT status, reminder_1_at FROM business_statement WHERE id = ${id}`,
    );
    expect(after.rows[0]).toEqual({ status: "sent", reminder_1_at: null });
    expect(sent.filter((message) => message.to === ownerEmail)).toEqual([]);
    expect(report.firstReminders + report.secondReminders).toBe(
      sent.filter((message) => message.to !== ownerEmail).length,
    );
  });

  it("finds no owner to mail for a demo business", async () => {
    expect((await businessOwners(handle.db, [shopId])).get(shopId)).toBeUndefined();
  });

  it("the booking tick leaves a demo booking past its time as it is", async () => {
    const code = await aCode();
    const late = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const [row] = await handle.db
      .insert(booking)
      .values({
        businessId: shopId,
        codeId: code.id,
        localDate: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(
          late,
        ),
        language: "es",
        answerBy: late,
        overAt: late,
      })
      .returning({ id: booking.id, demo: booking.demo });
    expect(row!.demo).toBe(true);
    await runBookingTick({ db: handle.db });
    const [after] = await handle.db
      .select({ status: booking.status })
      .from(booking)
      .where(eq(booking.id, row!.id));
    expect(after!.status).toBe("pending");
  });
});

describe("demo photos through the real jobs (spec 031b US5, T030)", () => {
  let dir: string;
  let storage: LocalObjectStorage;
  let media: LocalMediaStorage;
  let sandbox: InProcessSandbox;
  let recognizer: TesseractRecognizer;

  /** A demo asset as the seed stores it (apps/api/src/demo/assets). */
  const ASSET = readFileSync(
    new URL("../../../api/src/demo/assets/cover-test-house.webp", import.meta.url),
  );

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "guidesk-demo-photos-"));
    storage = new LocalObjectStorage({ dir, uploadUrl: "http://localhost/unused" });
    media = new LocalMediaStorage({
      dir,
      mediaUrl: "http://localhost/media",
      secret: Buffer.alloc(32, 1),
    });
    recognizer = new TesseractRecognizer();
    sandbox = new InProcessSandbox({
      readFeed: async () => ({ error: "internal" }),
      processFile: createFileProcessor({ storage, recognizer, mediaSink: media }),
    });
  });

  afterAll(async () => {
    await recognizer.terminate();
    await rm(dir, { recursive: true, force: true });
  });

  /** No metadata chunk survives the re-encode: only the image itself. */
  function expectBareWebp(bytes: Buffer | null) {
    expect(bytes!.subarray(8, 12).toString("latin1")).toBe("WEBP");
    for (const chunk of ["EXIF", "XMP ", "ICCP"]) {
      expect(bytes!.includes(Buffer.from(chunk))).toBe(false);
    }
  }

  it("makes a demo guide photo ready, as a host's", async () => {
    const mediaId = randomUUID();
    const uploadId = randomUUID();
    const objectKey = `uploads/${workspaceId}/${uploadId}`;
    await storage.put(objectKey, ASSET, "image/webp");
    await handle.db.insert(mediaObject).values({
      id: mediaId,
      workspaceId,
      kind: "image",
      status: "processing",
      objectPrefix: `media/${workspaceId}/${mediaId}/`,
    });
    await handle.db.insert(upload).values({
      id: uploadId,
      workspaceId,
      purpose: "media",
      objectKey,
      declaredType: "image/webp",
      declaredSize: ASSET.length,
      status: "received",
      mediaObjectId: mediaId,
    });
    await handle.db.update(mediaObject).set({ uploadId }).where(eq(mediaObject.id, mediaId));

    expect(
      await runMediaProcess(
        { db: handle.db, sandbox, storage, media, requireScan: false },
        { workspaceId, mediaId },
      ),
    ).toBe("ready");
    const [row] = await handle.db.select().from(mediaObject).where(eq(mediaObject.id, mediaId));
    expect(row!.status).toBe("ready");
    expect(Object.keys(row!.variants).sort()).toEqual(["large", "small"]);
    expectBareWebp(await media.get(`media/${workspaceId}/${mediaId}/large.webp`));
  });

  it("makes a demo business photo ready, as staff's", async () => {
    const id = randomUUID();
    const uploadKey = networkUploadKey(id);
    await storage.put(uploadKey, ASSET, "image/webp");
    await handle.db.insert(networkImage).values({
      id,
      businessId: shopId,
      position: 0,
      status: "processing",
      uploadKey,
      objectPrefix: networkMediaPrefix(id),
      declaredType: "image/webp",
      declaredSize: ASSET.length,
    });

    expect(
      await runNetworkImageProcess(
        { db: handle.db, sandbox, storage, media, requireScan: false },
        { imageId: id },
      ),
    ).toBe("ready");
    const [row] = await handle.db.select().from(networkImage).where(eq(networkImage.id, id));
    expect(row!.status).toBe("ready");
    expectBareWebp(await media.get(`${networkMediaPrefix(id)}large.webp`));
    expect(await storage.get(uploadKey)).toBeNull();
  });
});
