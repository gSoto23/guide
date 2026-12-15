import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HeadObjectCommand, NotFound, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalObjectStorage } from "../src/storage/local.adapter.js";
import { LocalMediaStorage, S3MediaStorage } from "../src/storage/media.js";
import { S3ObjectStorage } from "../src/storage/s3.adapter.js";

const key = `uploads/${randomUUID()}/${randomUUID()}`;
const now = new Date("2026-11-16T12:00:00.000Z");

describe("S3 presigned POST forms (T021, research R9)", () => {
  const storage = new S3ObjectStorage({
    bucket: "guidesk-uploads-test",
    now: () => now,
    // Test-only credentials: forms are signed locally, nothing is sent to AWS.
    client: new S3Client({
      region: "us-east-1",
      credentials: { accessKeyId: "AKIDTEST", secretAccessKey: "test-secret" },
    }),
  });

  it("fixes the key, the content type, and the size range, and expires after 10 minutes", async () => {
    const before = Date.now();
    const post = await storage.createPresignedPost({
      key,
      contentType: "image/jpeg",
      maxBytes: 10 * 1024 * 1024,
    });
    expect(post.url).toContain("guidesk-uploads-test");
    expect(post.fields).toMatchObject({ key, "Content-Type": "image/jpeg" });
    expect(post.expiresAt.toISOString()).toBe("2026-11-16T12:10:00.000Z");
    const policy = JSON.parse(Buffer.from(post.fields.Policy ?? "", "base64").toString("utf8")) as {
      expiration: string;
      conditions: unknown[];
    };
    expect(policy.conditions).toEqual(
      expect.arrayContaining([
        { bucket: "guidesk-uploads-test" },
        { key },
        ["eq", "$Content-Type", "image/jpeg"],
        ["content-length-range", 1, 10 * 1024 * 1024],
      ]),
    );
    const expiresInSeconds = (Date.parse(policy.expiration) - before) / 1000;
    expect(expiresInSeconds).toBeGreaterThan(590);
    expect(expiresInSeconds).toBeLessThanOrEqual(601);
  });
});

describe("S3 existence check (spec 029, O-03)", () => {
  // A stand-in client: the check sends one HEAD request and never reads the object.
  const answering = (answer: () => unknown) => {
    const sent: unknown[] = [];
    const client = {
      send: async (command: unknown) => {
        sent.push(command);
        return answer();
      },
    } as unknown as S3Client;
    return { storage: new S3ObjectStorage({ bucket: "guidesk-uploads-test", client }), sent };
  };

  it("answers with a HEAD request: true when found, false on NotFound", async () => {
    const found = answering(() => ({ ContentLength: 10 }));
    expect(await found.storage.exists(key)).toBe(true);
    expect(found.sent).toHaveLength(1);
    expect(found.sent[0]).toBeInstanceOf(HeadObjectCommand);
    const missing = answering(() => {
      throw new NotFound({ $metadata: {}, message: "NotFound" });
    });
    expect(await missing.storage.exists(key)).toBe(false);
    const broken = answering(() => {
      throw new Error("timeout");
    });
    await expect(broken.storage.exists(key)).rejects.toThrow("Could not check the uploaded object");
  });
});

describe("server-side upload puts (spec 031b, research R5)", () => {
  it("sends one PutObject with the key, type and bytes, and only under uploads/", async () => {
    const sent: unknown[] = [];
    const client = {
      send: async (command: unknown) => {
        sent.push(command);
        return {};
      },
    } as unknown as S3Client;
    const storage = new S3ObjectStorage({ bucket: "guidesk-uploads-test", client });
    await storage.put(key, Buffer.from("webp"), "image/webp");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toBeInstanceOf(PutObjectCommand);
    expect((sent[0] as PutObjectCommand).input).toMatchObject({
      Bucket: "guidesk-uploads-test",
      Key: key,
      ContentType: "image/webp",
    });
    await expect(storage.put("media/x/y", Buffer.from("x"), "image/webp")).rejects.toThrow(
      "Invalid upload key",
    );
    expect(sent).toHaveLength(1);
  });
});

describe("local storage stand-in (T021, development and test only)", () => {
  let dir: string;
  let clock = now;
  let storage: LocalObjectStorage;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "guidesk-uploads-"));
    storage = new LocalObjectStorage({
      dir,
      uploadUrl: "http://localhost:4000/api/v1/local-uploads",
      now: () => clock,
    });
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function form(contentType = "image/png", maxBytes = 100) {
    clock = now;
    return storage.createPresignedPost({ key, contentType, maxBytes });
  }

  it("stores bytes put by the server under an upload key, and refuses other keys", async () => {
    await storage.put(key, Buffer.from("demo"), "image/webp");
    expect((await storage.get(key))?.toString()).toBe("demo");
    await storage.delete(key);
    await expect(storage.put("uploads/../x", Buffer.from("x"), "image/webp")).rejects.toThrow(
      "Invalid upload key",
    );
  });

  it("stores a file that matches its signed form, then reads and deletes it", async () => {
    const post = await form();
    expect(post.url).toBe("http://localhost:4000/api/v1/local-uploads");
    const accepted = await storage.acceptUpload(post.fields, {
      contentType: "image/png",
      bytes: Buffer.from("png-bytes"),
    });
    expect(accepted).toEqual({ ok: true, key });
    expect((await storage.get(key))?.toString()).toBe("png-bytes");
    expect(await storage.exists(key)).toBe(true);
    await storage.delete(key);
    expect(await storage.get(key)).toBeNull();
    expect(await storage.exists(key)).toBe(false);
    await storage.delete(key);
  });

  it("refuses another key, content type, size, or an expired form", async () => {
    const post = await form();
    const file = { contentType: "image/png", bytes: Buffer.from("x") };
    const otherKey = `uploads/${randomUUID()}/${randomUUID()}`;
    expect(await storage.acceptUpload({ ...post.fields, key: otherKey }, file)).toEqual({
      ok: false,
      reason: "invalid_token",
    });
    expect(
      await storage.acceptUpload({ ...post.fields, key: "uploads/../../etc/passwd" }, file),
    ).toEqual({ ok: false, reason: "invalid_token" });
    expect(
      await storage.acceptUpload(post.fields, {
        contentType: "application/zip",
        bytes: file.bytes,
      }),
    ).toEqual({ ok: false, reason: "wrong_content_type" });
    expect(
      await storage.acceptUpload(post.fields, {
        contentType: "image/png",
        bytes: Buffer.alloc(101),
      }),
    ).toEqual({ ok: false, reason: "too_large" });
    expect(await storage.acceptUpload({ ...post.fields, "x-max-bytes": "999999" }, file)).toEqual({
      ok: false,
      reason: "invalid_token",
    });
    clock = new Date(now.getTime() + 11 * 60 * 1000);
    expect(await storage.acceptUpload(post.fields, file)).toEqual({ ok: false, reason: "expired" });
  });
});

describe("media storage (feature 003 T034, research R9)", () => {
  const ws = randomUUID();
  const mediaId = randomUUID();
  const key = `media/${ws}/${mediaId}/large.webp`;
  let dir: string;
  let clock = new Date("2026-11-17T12:00:00Z");
  let media: LocalMediaStorage;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "guidesk-media-"));
    media = new LocalMediaStorage({
      dir,
      mediaUrl: "http://localhost:4000/api/v1/dev/media",
      secret: Buffer.alloc(32, 9),
      now: () => clock,
    });
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("puts, reads, and deletes by prefix", async () => {
    await media.put(key, Buffer.from("image"), "image/webp");
    expect((await media.get(key))?.toString()).toBe("image");
    const otherKey = `media/${ws}/${randomUUID()}/large.webp`;
    await media.put(otherKey, Buffer.from("other"), "image/webp");
    await media.deletePrefix(`media/${ws}/${mediaId}/`);
    expect(await media.get(key)).toBeNull();
    expect(await media.get(otherKey)).not.toBeNull();
  });

  it("refuses keys outside the media layout", async () => {
    await expect(media.put("uploads/x/y", Buffer.from("x"), "image/webp")).rejects.toThrow();
    await expect(media.get(`media/${ws}/../../etc/passwd`)).rejects.toThrow();
    await expect(media.deletePrefix(`media/${ws}/`)).rejects.toThrow();
  });

  it("signs URLs that expire after 15 minutes and refuses tampering", async () => {
    const url = new URL(await media.signedUrl(key, "image/webp"));
    const query = Object.fromEntries(url.searchParams.entries());
    expect(media.verify(query)).toEqual({ key, contentType: "image/webp" });
    expect(media.verify({ ...query, type: "text/html" })).toBeNull();
    expect(media.verify({ ...query, key: `media/${ws}/${randomUUID()}/large.webp` })).toBeNull();
    clock = new Date(clock.getTime() + 16 * 60 * 1000);
    expect(media.verify(query)).toBeNull();
  });

  it("signs S3 GET URLs inline with the stored type for 15 minutes", async () => {
    const s3 = new S3MediaStorage({
      bucket: "guidesk-media-test",
      client: new S3Client({
        region: "us-east-1",
        credentials: { accessKeyId: "AKIDTEST", secretAccessKey: "test-secret" },
      }),
    });
    const url = new URL(await s3.signedUrl(key, "image/webp"));
    expect(url.hostname).toBe("guidesk-media-test.s3.us-east-1.amazonaws.com");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("response-content-type")).toBe("image/webp");
    expect(url.searchParams.get("response-content-disposition")).toBe("inline");
  });

  it("reports local uploads as unscanned", async () => {
    const local = new LocalObjectStorage({ dir, uploadUrl: "http://localhost:4000/upload" });
    expect(await local.scanStatus()).toBe("unscanned");
  });
});

/**
 * Spec 031b T034: the SDK signs on the bucket's regional host, and the portal's and the guide's CSPs
 * listed only the global one, so staging showed no photo. This ties the signed host to the list in
 * infra/storage.ts, so an SDK change that moves it fails here rather than on staging.
 */
describe("signed hosts and the CSP origins in infra (spec 031b T034)", () => {
  const client = new S3Client({
    region: "us-east-1",
    credentials: { accessKeyId: "AKIDTEST", secretAccessKey: "test-secret" },
  });
  const infra = (file: string) =>
    readFile(new URL(`../../../infra/${file}`, import.meta.url), "utf8");

  it("lists the host that media and upload URLs are signed on, for the portal and the guide", async () => {
    const media = new S3MediaStorage({ bucket: "bucket", client });
    const uploads = new S3ObjectStorage({ bucket: "bucket", client, now: () => now });
    const get = new URL(
      await media.signedUrl(`media/${randomUUID()}/${randomUUID()}/small.webp`, "image/webp"),
    );
    const post = new URL(
      (await uploads.createPresignedPost({ key, contentType: "image/jpeg", maxBytes: 1 })).url,
    );
    expect(post.host).toBe(get.host);
    // `bucketOrigins` writes the signed host with the bucket's name in it.
    const listed = `https://${get.host.replace(/^bucket\./, `\${bucket.name}.`)}`;
    expect(listed).toBe(`https://\${bucket.name}.s3.us-east-1.amazonaws.com`);
    expect(await infra("storage.ts")).toContain(listed);
    const web = await infra("web.ts");
    expect(web).toContain("MEDIA_ORIGINS: bucketOrigins(media),");
    expect(web).toContain("UPLOAD_ORIGINS: bucketOrigins(uploads),");
    expect(await infra("guide.ts")).toContain("GUIDE_MEDIA_ORIGINS: bucketOrigins(media),");
  });
});
