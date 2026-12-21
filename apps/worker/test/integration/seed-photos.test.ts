import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb, mediaObject, networkImage, upload, type DbHandle } from "@guidesk/db";
import { networkMediaPrefix, networkUploadKey } from "@guidesk/domain";
import { InProcessSandbox, LocalMediaStorage, LocalObjectStorage } from "@guidesk/integrations";
import { createFileProcessor, TesseractRecognizer } from "@guidesk/sandbox/in-process";
import { runMediaProcess } from "../../src/jobs/media-process.js";
import { runNetworkImageProcess } from "../../src/jobs/network-image-process.js";
import { seed, useChatDb } from "./chat-helpers.js";

/**
 * The seed command's photos (spec 031b US5, spec 039 US2): the assets it stores go through the
 * same jobs as a host's or staff's upload and come out ready, with no metadata. Fictional data.
 */
let handle: DbHandle;
let shopId = "";
let workspaceId = "";

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
  workspaceId = (await seed({ timeZone: "America/Costa_Rica" })).workspaceId;
  const created = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO business (name, category) VALUES ('Soda de Prueba', 'food') RETURNING id`);
  shopId = created.rows[0]!.id;
});

afterAll(async () => {
  await handle.pool.end();
});

describe("seed photos through the real jobs (spec 031b US5, spec 039 US2)", () => {
  let dir: string;
  let storage: LocalObjectStorage;
  let media: LocalMediaStorage;
  let sandbox: InProcessSandbox;
  let recognizer: TesseractRecognizer;

  /** An asset as the seed stores it. */
  const ASSET = readFileSync(
    new URL("../../../api/src/demo/assets/cover-test-house.webp", import.meta.url),
  );

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "guidesk-seed-photos-"));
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

  it("makes a seeded guide photo ready, as a host's", async () => {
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

  it("makes a seeded business photo ready, as staff's", async () => {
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
