import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DeleteObjectsCommand,
  GetBucketVersioningCommand,
  ListObjectsV2Command,
  type S3Client,
} from "@aws-sdk/client-s3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalPrefixSweeper, S3PrefixSweeper } from "../src/storage/sweep.js";

/** Spec 040 Part C: the stage reset counts and deletes every file under its three prefixes. */
describe("S3PrefixSweeper", () => {
  /** A bucket in memory that answers in pages of 1000, as S3 does. */
  function fakeBucket(keys: string[], status?: "Enabled" | "Suspended") {
    const stored = new Set(keys);
    const sent: string[] = [];
    const client = {
      send: async (command: unknown) => {
        if (command instanceof ListObjectsV2Command) {
          const { Prefix = "", ContinuationToken } = command.input;
          sent.push(`list ${Prefix}`);
          const all = [...stored].filter((key) => key.startsWith(Prefix)).sort();
          const start = ContinuationToken ? Number(ContinuationToken) : 0;
          const page = all.slice(start, start + 1000);
          const truncated = start + 1000 < all.length;
          return {
            Contents: page.map((Key) => ({ Key })),
            IsTruncated: truncated,
            NextContinuationToken: truncated ? String(start + 1000) : undefined,
          };
        }
        if (command instanceof DeleteObjectsCommand) {
          const objects = command.input.Delete?.Objects ?? [];
          sent.push(`delete ${objects.length}`);
          for (const object of objects) stored.delete(object.Key!);
          return { Errors: [] };
        }
        if (command instanceof GetBucketVersioningCommand) return { Status: status };
        throw new Error("unexpected command");
      },
    } as unknown as S3Client;
    return { client, stored, sent };
  }

  const many = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(5, "0")}`);

  it("counts across pages and only under the prefix", async () => {
    const bucket = fakeBucket([...many("media/a/", 2500), ...many("other/", 3)]);
    const sweeper = new S3PrefixSweeper({ bucket: "b", client: bucket.client });
    expect(await sweeper.count("media/")).toBe(2500);
  });

  it("deletes in batches of at most 1000 until nothing is left, and keeps other keys", async () => {
    const bucket = fakeBucket([
      ...many("uploads/x/", 2100),
      "malware-protection-resource-validation-object",
    ]);
    const sweeper = new S3PrefixSweeper({ bucket: "b", client: bucket.client });
    expect(await sweeper.deleteAll("uploads/")).toBe(2100);
    expect([...bucket.stored]).toEqual(["malware-protection-resource-validation-object"]);
    expect(bucket.sent.filter((line) => line.startsWith("delete"))).toEqual([
      "delete 1000",
      "delete 1000",
      "delete 100",
    ]);
  });

  it("says whether the bucket keeps old versions", async () => {
    for (const [status, expected] of [
      [undefined, "off"],
      ["Enabled", "enabled"],
      ["Suspended", "suspended"],
    ] as const) {
      const bucket = fakeBucket([], status);
      expect(await new S3PrefixSweeper({ bucket: "b", client: bucket.client }).versioning()).toBe(
        expected,
      );
    }
  });
});

describe("LocalPrefixSweeper", () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "guidesk-sweep-"));
    await mkdir(join(dir, "media", "w", "m"), { recursive: true });
    await writeFile(join(dir, "media", "w", "m", "large.webp"), "x");
    await writeFile(join(dir, "media", "w", "m", "small.webp"), "x");
    await mkdir(join(dir, "uploads"), { recursive: true });
    await writeFile(join(dir, "uploads", "one"), "x");
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("counts and deletes the files of one prefix, and a missing one is empty", async () => {
    const sweeper = new LocalPrefixSweeper({ dir });
    expect(await sweeper.count("media/")).toBe(2);
    expect(await sweeper.count("transcripts/")).toBe(0);
    expect(await sweeper.deleteAll("media/")).toBe(2);
    expect(await sweeper.count("media/")).toBe(0);
    expect(await readdir(dir)).toEqual(["uploads"]);
    expect(await sweeper.versioning()).toBe("off");
  });
});
