import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { and, eq, inArray } from "drizzle-orm";
import { mediaObject, networkImage, souvenir, upload, type Database } from "@guidesk/db";
import {
  JOB_QUEUES,
  networkMediaPrefix,
  networkUploadKey,
  type MediaProcessJob,
  type NetworkImageProcessJob,
} from "@guidesk/domain";
import type { ObjectStoragePort } from "@guidesk/integrations";
import type { PhotoQueue } from "./benefits-history.js";
import type { DemoNetwork } from "./network.js";
import { DEMO_BUSINESSES } from "./network-content.js";

/**
 * Spec 031b US5 (research R5): the demo's photos go through the upload path a host's or a staff
 * member's photo takes. Each file is stored under its upload key with its row in `uploading`; once
 * the demo commits, the row moves to `processing` and the worker gets the job the API would send,
 * so the malware scan, the resizing and the metadata stripping are the same.
 */
/**
 * `src/demo/assets/` from both `src/demo/` (tests) and `dist/demo/` (the API image, which ships
 * `src/`; research R5): the build copies no image.
 */
const ASSETS = new URL("../../src/demo/assets/", import.meta.url);
const CONTENT_TYPE = "image/webp";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Storage = Pick<ObjectStoragePort, "put">;

/** The photos a run stored, to queue once it commits. */
export interface DemoPhotos {
  media: string[];
  network: string[];
}

function readDemoAsset(file: string): Promise<Buffer> {
  return readFile(new URL(file, ASSETS));
}

/**
 * A workspace's guide photos (covers, block photos, image items, extras), stored as
 * `GuideMediaService.create` stores them. Each file is stored once and its media reused.
 */
export function guidePhotos(
  tx: Tx,
  storage: Storage,
  photos: DemoPhotos,
  input: { workspaceId: string; ownerId: string },
): (file: string) => Promise<string> {
  const made = new Map<string, string>();
  return async (file) => {
    const known = made.get(file);
    if (known) return known;
    const bytes = await readDemoAsset(file);
    const mediaId = randomUUID();
    const uploadId = randomUUID();
    const objectKey = `uploads/${input.workspaceId}/${uploadId}`;
    await tx.insert(mediaObject).values({
      id: mediaId,
      workspaceId: input.workspaceId,
      kind: "image",
      status: "uploading",
      objectPrefix: `media/${input.workspaceId}/${mediaId}/`,
      createdBy: input.ownerId,
    });
    await tx.insert(upload).values({
      id: uploadId,
      workspaceId: input.workspaceId,
      purpose: "media",
      objectKey,
      declaredType: CONTENT_TYPE,
      declaredSize: bytes.length,
      createdBy: input.ownerId,
      mediaObjectId: mediaId,
    });
    await tx.update(mediaObject).set({ uploadId }).where(eq(mediaObject.id, mediaId));
    await storage.put(objectKey, bytes, CONTENT_TYPE);
    photos.media.push(mediaId);
    made.set(file, mediaId);
    return mediaId;
  };
}

/** A network photo (a business's, or a souvenir's with no business), as staff add one. */
async function storeNetworkPhoto(
  tx: Tx,
  storage: Storage,
  photos: DemoPhotos,
  input: { businessId: string | null; position: number | null; file: string; staffUserId: string },
): Promise<string> {
  const bytes = await readDemoAsset(input.file);
  const id = randomUUID();
  const uploadKey = networkUploadKey(id);
  await tx.insert(networkImage).values({
    id,
    businessId: input.businessId,
    position: input.position,
    uploadKey,
    objectPrefix: networkMediaPrefix(id),
    declaredType: CONTENT_TYPE,
    declaredSize: bytes.length,
    createdBy: input.staffUserId,
  });
  await storage.put(uploadKey, bytes, CONTENT_TYPE);
  photos.network.push(id);
  return id;
}

/**
 * The photos of the businesses this run made, and of their souvenirs: a business found from an
 * earlier run already has them (research R11).
 */
export async function addNetworkPhotos(
  tx: Tx,
  storage: Storage,
  photos: DemoPhotos,
  input: { network: DemoNetwork; staffUserId: string },
): Promise<void> {
  for (const made of input.network.businesses.filter((item) => item.created)) {
    const content = DEMO_BUSINESSES.find((item) => item.name === made.name)!;
    for (const [position, file] of content.photos.entries()) {
      await storeNetworkPhoto(tx, storage, photos, {
        businessId: made.id,
        position,
        file,
        staffUserId: input.staffUserId,
      });
    }
    for (const item of made.souvenirs) {
      const file = content.souvenirs.find((entry) => entry.name === item.name)!.photo;
      const imageId = await storeNetworkPhoto(tx, storage, photos, {
        businessId: null,
        position: null,
        file,
        staffUserId: input.staffUserId,
      });
      await tx.update(souvenir).set({ imageId }).where(eq(souvenir.id, item.id));
    }
  }
}

/**
 * After the commit: each photo goes to `processing` and the worker gets it once, with the options
 * of `GuideMediaService.complete` and `NetworkImagesService.complete`.
 */
export async function queueDemoPhotos(
  db: Database,
  jobs: PhotoQueue,
  photos: DemoPhotos,
): Promise<void> {
  if (photos.media.length > 0) {
    const media = await db
      .update(mediaObject)
      .set({ status: "processing" })
      .where(and(inArray(mediaObject.id, photos.media), eq(mediaObject.status, "uploading")))
      .returning({
        id: mediaObject.id,
        workspaceId: mediaObject.workspaceId,
        uploadId: mediaObject.uploadId,
      });
    const uploads = media.flatMap((row) => (row.uploadId ? [row.uploadId] : []));
    if (uploads.length > 0) {
      await db.update(upload).set({ status: "received" }).where(inArray(upload.id, uploads));
    }
    for (const row of media) {
      await jobs.send(
        JOB_QUEUES.mediaProcess,
        { workspaceId: row.workspaceId, mediaId: row.id } satisfies MediaProcessJob,
        { startAfter: 1, retryLimit: 12, retryDelay: 10 },
      );
    }
  }
  if (photos.network.length > 0) {
    const images = await db
      .update(networkImage)
      .set({ status: "processing" })
      .where(and(inArray(networkImage.id, photos.network), eq(networkImage.status, "uploading")))
      .returning({ id: networkImage.id });
    for (const row of images) {
      await jobs.send(
        JOB_QUEUES.networkImageProcess,
        { imageId: row.id } satisfies NetworkImageProcessJob,
        {
          singletonKey: row.id,
          retryLimit: 8,
          retryDelay: 10,
          retryBackoff: true,
          expireInSeconds: 300,
        },
      );
    }
  }
}
