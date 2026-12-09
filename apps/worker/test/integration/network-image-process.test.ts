import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, networkImage, type DbHandle } from "@guidesk/db";
import { networkMediaPrefix, networkUploadKey } from "@guidesk/domain";
import {
  InProcessSandbox,
  LocalMediaStorage,
  LocalObjectStorage,
  type ObjectStoragePort,
  type ScanStatus,
} from "@guidesk/integrations";
import { createFileProcessor, TesseractRecognizer } from "@guidesk/sandbox/in-process";
import { runNetworkImageProcess } from "../../src/jobs/network-image-process.js";
import { ScanPendingError } from "../../src/jobs/scan.js";

/**
 * network-image.process (spec 027 T025, research R11, SEC-10): the scan wait, cleaning through the
 * file processor's image path into the media bucket, and rejections with nothing stored.
 */
let handle: DbHandle;
let dir: string;
let storage: LocalObjectStorage;
let media: LocalMediaStorage;
let sandbox: InProcessSandbox;
let recognizer: TesseractRecognizer;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  dir = await mkdtemp(join(tmpdir(), "guidesk-network-image-"));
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
  await handle.pool.end();
});

/** A synthetic JPEG with GPS coordinates in its EXIF block (apps/sandbox/test/fixtures/media). */
const ENTRANCE = readFileSync(
  new URL("../../../sandbox/test/fixtures/media/entrance-gps.jpg", import.meta.url),
);

async function seed(bytes: Buffer) {
  const id = randomUUID();
  const uploadKey = networkUploadKey(id);
  await mkdir(dirname(join(dir, uploadKey)), { recursive: true });
  await writeFile(join(dir, uploadKey), bytes);
  await handle.db.insert(networkImage).values({
    id,
    status: "processing",
    uploadKey,
    objectPrefix: networkMediaPrefix(id),
    declaredType: "image/jpeg",
    declaredSize: bytes.length,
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
  const [result] = await handle.db.select().from(networkImage).where(eq(networkImage.id, id));
  return result!;
}

describe("network-image.process (T025)", () => {
  it("cleans a photo into the media bucket and marks it ready", async () => {
    const { id, uploadKey } = await seed(ENTRANCE);
    const outcome = await runNetworkImageProcess(
      { db: handle.db, sandbox, storage, requireScan: false },
      { imageId: id },
    );
    expect(outcome).toBe("ready");
    const ready = await row(id);
    expect(ready).toMatchObject({ status: "ready", width: 1200, height: 800 });
    expect(Object.keys(ready.variants)).toEqual(["large", "small"]);
    const large = await media.get(`${networkMediaPrefix(id)}large.webp`);
    expect(large!.subarray(8, 12).toString("latin1")).toBe("WEBP");
    expect(large!.includes(Buffer.from("Synthetic test camera"))).toBe(false);
    expect(await storage.get(uploadKey)).toBeNull();
  });

  it("waits for the scan and rejects threats", async () => {
    const pending = await seed(ENTRANCE);
    await expect(
      runNetworkImageProcess(
        { db: handle.db, sandbox, storage: scanning("pending"), requireScan: true },
        { imageId: pending.id },
      ),
    ).rejects.toBeInstanceOf(ScanPendingError);
    const infected = await seed(ENTRANCE);
    expect(
      await runNetworkImageProcess(
        { db: handle.db, sandbox, storage: scanning("threats"), requireScan: true },
        { imageId: infected.id },
      ),
    ).toBe("rejected");
    expect(await row(infected.id)).toMatchObject({ status: "rejected", rejectReason: "malware" });
    expect(await storage.get(infected.uploadKey)).toBeNull();
  });

  it("rejects HTML posing as a JPEG and stores nothing", async () => {
    const { id, uploadKey } = await seed(Buffer.from("<!doctype html><script>alert(1)</script>"));
    expect(
      await runNetworkImageProcess(
        { db: handle.db, sandbox, storage, requireScan: false },
        { imageId: id },
      ),
    ).toBe("rejected");
    expect((await row(id)).status).toBe("rejected");
    expect(await media.get(`${networkMediaPrefix(id)}large.webp`)).toBeNull();
    expect(await storage.get(uploadKey)).toBeNull();
  });

  it("skips images that are not processing", async () => {
    const { id } = await seed(ENTRANCE);
    await handle.db.update(networkImage).set({ status: "ready" }).where(eq(networkImage.id, id));
    expect(
      await runNetworkImageProcess(
        { db: handle.db, sandbox, storage, requireScan: false },
        { imageId: id },
      ),
    ).toBe("skipped");
  });
});
