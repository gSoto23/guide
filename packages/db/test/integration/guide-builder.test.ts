import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  createDb,
  createGuideForProperty,
  guideSection,
  guideSharedLink,
  mediaObject,
  property,
  sharedBlock,
  user,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * Spec 032b migration 0062: the block photo and the shared block's «Todas las casas, también las
 * nuevas» flag, which decides whether a new house's guide starts excluded. Fictional data.
 */
let handle: DbHandle;
const owner = `owner-${randomUUID()}`;
const ws = randomUUID();

async function newProperty(): Promise<string> {
  const [row] = await handle.db
    .insert(property)
    .values({
      workspaceId: ws,
      name: "Casa",
      country: "CR",
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: owner,
    })
    .returning({ id: property.id });
  return row!.id;
}

async function newBlock(allProperties?: boolean): Promise<string> {
  const [row] = await handle.db
    .insert(sharedBlock)
    .values({
      workspaceId: ws,
      sectionKind: "house_rules",
      name: "Reglas",
      ...(allProperties === undefined ? {} : { allProperties }),
    })
    .returning({ id: sharedBlock.id });
  return row!.id;
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db.insert(user).values({ id: owner, name: owner, email: `${owner}@example.com` });
  await handle.db.insert(workspace).values({ id: ws, name: "W", createdBy: owner });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("spec 032b guide builder columns", () => {
  it("keeps today's behaviour for shared blocks: every house, new ones included", async () => {
    const blockId = await newBlock();
    const [row] = await handle.db
      .select({ all: sharedBlock.allProperties })
      .from(sharedBlock)
      .where(eq(sharedBlock.id, blockId));
    expect(row?.all).toBe(true);
  });

  it("starts a new house excluded from blocks shared with chosen houses only", async () => {
    const everyHouse = await newBlock(true);
    const chosenOnly = await newBlock(false);
    const propertyId = await newProperty();
    const { guideId } = await createGuideForProperty(handle.db, {
      workspaceId: ws,
      propertyId,
      guideLanguages: ["es"],
    });
    const links = await handle.db
      .select({ blockId: guideSharedLink.sharedBlockId, mode: guideSharedLink.mode })
      .from(guideSharedLink)
      .where(eq(guideSharedLink.guideId, guideId));
    expect(links).toEqual([{ blockId: chosenOnly, mode: "exclude" }]);
    expect(links.some((link) => link.blockId === everyHouse)).toBe(false);
  });

  it("clears a block's photo when its media is deleted", async () => {
    const propertyId = await newProperty();
    const { guideId } = await createGuideForProperty(handle.db, {
      workspaceId: ws,
      propertyId,
      guideLanguages: ["es"],
    });
    const [media] = await handle.db
      .insert(mediaObject)
      .values({ workspaceId: ws, kind: "image", status: "ready", objectPrefix: `media/${ws}/x/` })
      .returning({ id: mediaObject.id });
    const where = and(eq(guideSection.guideId, guideId), eq(guideSection.kind, "wifi"));
    await handle.db.update(guideSection).set({ coverMediaId: media!.id }).where(where);
    await handle.db.delete(mediaObject).where(eq(mediaObject.id, media!.id));
    const [section] = await handle.db
      .select({ cover: guideSection.coverMediaId })
      .from(guideSection)
      .where(where);
    expect(section?.cover).toBeNull();
  });
});
