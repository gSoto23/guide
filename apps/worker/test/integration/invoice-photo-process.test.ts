import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb, invoicePhoto, type DbHandle } from "@guidesk/db";
import { invoiceMediaPrefix, invoiceUploadKey } from "@guidesk/domain";
import {
  InProcessSandbox,
  LocalMediaStorage,
  LocalObjectStorage,
  type ObjectStoragePort,
  type SandboxPort,
  type ScanStatus,
} from "@guidesk/integrations";
import { createFileProcessor, TesseractRecognizer } from "@guidesk/sandbox/in-process";
import { IMAGE_SCAN_TIMEOUT_MS } from "../../src/jobs/clean-image.js";
import {
  createInvoicePhotoProcessHandler,
  runInvoicePhotoProcess,
} from "../../src/jobs/invoice-photo-process.js";
import { ScanPendingError } from "../../src/jobs/scan.js";

/**
 * invoice-photo.process (spec 029 T033, research R8, SEC-10): the scan wait, the cleaning through
 * the file processor's image path into the media bucket under `media/{business}/{photo}/`, and
 * rejections with nothing kept.
 */
let handle: DbHandle;
let dir: string;
let storage: LocalObjectStorage;
let media: LocalMediaStorage;
let sandbox: InProcessSandbox;
let recognizer: TesseractRecognizer;
let businessId = "";
let accessId = "";
let validationId = "";

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  dir = await mkdtemp(join(tmpdir(), "guidesk-invoice-photo-"));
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
  const business = await handle.db.execute<{ id: string }>(
    sql`INSERT INTO business (name, category) VALUES ('Soda Factura Prueba', 'food') RETURNING id`,
  );
  businessId = business.rows[0]!.id;
  const access = await handle.db.execute<{ id: string }>(
    sql`INSERT INTO business_access (business_id, email, role)
        VALUES (${businessId}, 'caja-factura@example.com', 'cashier') RETURNING id`,
  );
  accessId = access.rows[0]!.id;
  const validation = await handle.db.execute<{ id: string }>(
    sql`INSERT INTO code_validation (business_id, business_access_id, result, typed_code)
        VALUES (${businessId}, ${accessId}, 'unknown', 'PRUEBA') RETURNING id`,
  );
  validationId = validation.rows[0]!.id;
});

afterAll(async () => {
  await recognizer.terminate();
  await rm(dir, { recursive: true, force: true });
  await handle.pool.end();
});

/** A synthetic JPEG with GPS coordinates in its EXIF block (apps/sandbox/test/fixtures/media). */
const RECEIPT = readFileSync(
  new URL("../../../sandbox/test/fixtures/media/entrance-gps.jpg", import.meta.url),
);

async function seed(bytes: Buffer) {
  const id = randomUUID();
  const uploadKey = invoiceUploadKey(businessId, id);
  await mkdir(dirname(join(dir, uploadKey)), { recursive: true });
  await writeFile(join(dir, uploadKey), bytes);
  await handle.db.insert(invoicePhoto).values({
    id,
    businessId,
    validationId,
    businessAccessId: accessId,
    status: "processing",
    declaredType: "image/jpeg",
    declaredSize: Math.min(bytes.length, 1024 * 1024),
    uploadKey,
  });
  return { id, uploadKey };
}

function scanning(status: ScanStatus): ObjectStoragePort {
  return new Proxy(storage, {
    get: (target, property) =>
      property === "scanStatus" ? async () => status : Reflect.get(target, property, target),
  }) as ObjectStoragePort;
}

async function row(id: string) {
  const [result] = await handle.db.select().from(invoicePhoto).where(eq(invoicePhoto.id, id));
  return result!;
}

const deps = () => ({ db: handle.db, sandbox, storage, media, requireScan: false });

describe("invoice-photo.process (T033)", () => {
  it("keeps one cleaned WebP as the invoice and deletes the upload", async () => {
    const { id, uploadKey } = await seed(RECEIPT);
    expect(await runInvoicePhotoProcess(deps(), { photoId: id })).toBe("ready");
    const ready = await row(id);
    expect(ready).toMatchObject({
      status: "ready",
      objectKey: `${invoiceMediaPrefix(businessId, id)}large.webp`,
      rejectReason: null,
    });
    const invoice = await media.get(ready.objectKey!);
    expect(invoice!.subarray(8, 12).toString("latin1")).toBe("WEBP");
    expect(invoice!.includes(Buffer.from("Synthetic test camera"))).toBe(false);
    expect(invoice!.includes(Buffer.from("EXIF"))).toBe(false);
    expect(await storage.get(uploadKey)).toBeNull();
  });

  it("waits for the scan, rejects threats and gives up after the timeout", async () => {
    const pending = await seed(RECEIPT);
    const waiting = { ...deps(), storage: scanning("pending"), requireScan: true };
    const { createdAt } = await row(pending.id);
    await expect(
      runInvoicePhotoProcess(
        waiting,
        { photoId: pending.id },
        new Date(createdAt.getTime() + IMAGE_SCAN_TIMEOUT_MS - 1_000),
      ),
    ).rejects.toBeInstanceOf(ScanPendingError);
    expect(
      await runInvoicePhotoProcess(
        waiting,
        { photoId: pending.id },
        new Date(createdAt.getTime() + IMAGE_SCAN_TIMEOUT_MS + 1_000),
      ),
    ).toBe("rejected");
    expect(await row(pending.id)).toMatchObject({
      status: "rejected",
      rejectReason: "scan_timeout",
    });

    const infected = await seed(RECEIPT);
    expect(
      await runInvoicePhotoProcess(
        { ...deps(), storage: scanning("threats"), requireScan: true },
        { photoId: infected.id },
      ),
    ).toBe("rejected");
    expect(await row(infected.id)).toMatchObject({ status: "rejected", rejectReason: "malware" });
    expect(await storage.get(infected.uploadKey)).toBeNull();
  });

  it("rejects HTML posing as a JPEG and keeps nothing", async () => {
    const { id, uploadKey } = await seed(Buffer.from("<!doctype html><script>alert(1)</script>"));
    expect(await runInvoicePhotoProcess(deps(), { photoId: id })).toBe("rejected");
    expect(await row(id)).toMatchObject({
      status: "rejected",
      rejectReason: "unsupported_type",
      objectKey: null,
    });
    expect(await media.get(`${invoiceMediaPrefix(businessId, id)}large.webp`)).toBeNull();
    expect(await storage.get(uploadKey)).toBeNull();
  });

  it("rejects the photo when the last attempt fails, and skips one already done", async () => {
    const { id } = await seed(RECEIPT);
    const down: SandboxPort = {
      readFeed: (input) => sandbox.readFeed(input),
      processFile: async () => {
        throw new Error("file processor unreachable");
      },
    };
    const handler = createInvoicePhotoProcessHandler({ ...deps(), sandbox: down });
    const job = { id: randomUUID(), data: { photoId: id }, retryLimit: 8 };
    await expect(handler([{ ...job, retryCount: 3 }])).rejects.toThrow(/unreachable/);
    expect((await row(id)).status).toBe("processing");
    await expect(handler([{ ...job, retryCount: 8 }])).rejects.toThrow(/unreachable/);
    expect(await row(id)).toMatchObject({ status: "rejected", rejectReason: "scan_timeout" });

    // A repeated job never overwrites the outcome.
    expect(await runInvoicePhotoProcess(deps(), { photoId: id })).toBe("skipped");
  });
});
