import { readdir, rm } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import {
  DeleteObjectsCommand,
  GetBucketVersioningCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";

/**
 * Every object under one of the stage reset's prefixes (spec 040 Part C, FR-C04): counted on the
 * dry run, deleted after the reset's transaction. Only these three prefixes; the bucket's other
 * objects, such as GuardDuty's validation object, stay.
 */
export const SWEPT_PREFIXES = ["uploads/", "transcripts/", "media/"] as const;
export type SweptPrefix = (typeof SWEPT_PREFIXES)[number];

/** Whether a bucket keeps old versions of what is deleted (`off` when it never had versioning). */
export type BucketVersioning = "enabled" | "suspended" | "off";

export interface PrefixSweeper {
  count(prefix: SweptPrefix): Promise<number>;
  /** Deletes every object under the prefix and returns how many it deleted. */
  deleteAll(prefix: SweptPrefix): Promise<number>;
  versioning(): Promise<BucketVersioning>;
}

/** S3 returns at most 1000 keys a page, and deletes at most 1000 a call. */
export class S3PrefixSweeper implements PrefixSweeper {
  private readonly client: S3Client;

  constructor(private readonly options: { bucket: string; client?: S3Client }) {
    this.client = options.client ?? new S3Client({ region: "us-east-1" });
  }

  private async *pages(prefix: SweptPrefix): AsyncGenerator<string[]> {
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.options.bucket,
          Prefix: prefix,
          MaxKeys: 1000,
          ContinuationToken: token,
        }),
      );
      yield (page.Contents ?? []).map((object) => object.Key).filter((key): key is string => !!key);
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  }

  async count(prefix: SweptPrefix): Promise<number> {
    let total = 0;
    for await (const keys of this.pages(prefix)) total += keys.length;
    return total;
  }

  async deleteAll(prefix: SweptPrefix): Promise<number> {
    let total = 0;
    // Each page is deleted before the next is listed, so the listing never skips a key.
    for (;;) {
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.options.bucket, Prefix: prefix, MaxKeys: 1000 }),
      );
      const keys = (page.Contents ?? [])
        .map((object) => object.Key)
        .filter((key): key is string => !!key);
      if (keys.length === 0) return total;
      const result = await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.options.bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
        }),
      );
      if ((result.Errors ?? []).length > 0) {
        throw new Error(`S3 refused to delete ${result.Errors!.length} objects under ${prefix}`);
      }
      total += keys.length;
    }
  }

  async versioning(): Promise<BucketVersioning> {
    const result = await this.client.send(
      new GetBucketVersioningCommand({ Bucket: this.options.bucket }),
    );
    if (result.Status === "Enabled") return "enabled";
    return result.Status === "Suspended" ? "suspended" : "off";
  }
}

/** Locally every prefix is a folder under the uploads folder. */
export class LocalPrefixSweeper implements PrefixSweeper {
  private readonly root: string;

  constructor(options: { dir: string }) {
    this.root = resolve(options.dir);
  }

  private folder(prefix: SweptPrefix): string {
    const path = resolve(join(this.root, prefix));
    if (!path.startsWith(this.root + sep)) throw new Error("Invalid prefix");
    return path;
  }

  async count(prefix: SweptPrefix): Promise<number> {
    const entries = await readdir(this.folder(prefix), {
      recursive: true,
      withFileTypes: true,
    }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    return entries.filter((entry) => entry.isFile()).length;
  }

  async deleteAll(prefix: SweptPrefix): Promise<number> {
    const total = await this.count(prefix);
    await rm(this.folder(prefix), { recursive: true, force: true });
    return total;
  }

  async versioning(): Promise<BucketVersioning> {
    return "off";
  }
}
