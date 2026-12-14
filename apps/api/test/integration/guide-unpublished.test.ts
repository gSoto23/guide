import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuideView,
  PropertyDetail,
  PublishCheck,
  SectionView,
  SectionWriteResult,
  SharedBlockView,
} from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { guideApi } from "./guest-helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032c US4 (T041, research R8): «Cambios sin publicar» shows only while the draft differs
 * from what guests read. Undoing an edit by hand clears it: a block moved down and back, a text
 * edited and restored, an item added and deleted, a block hidden and shown. A real change sets
 * it, a guide never published stays clear, and publishing unchanged content keeps the version.
 * A shared block follows the same rule against its published snapshot. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let propertyId: string;

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "unpublished");
  propertyId = await house("Casa Almendro");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

async function house(name: string): Promise<string> {
  const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
    ...READY_FACTS,
    name,
  });
  expect(created.statusCode, created.body).toBe(201);
  return (created.json() as PropertyDetail).id;
}

const api = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", suffix: string, body?: object) =>
  guideApi(ctx, team.owner, team, propertyId, method, `/guide${suffix}`, body);

async function view(id = propertyId): Promise<GuideView> {
  const response = await guideApi(ctx, team.owner, team, id, "GET", "/guide");
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as GuideView;
}

const sectionOf = (guide: GuideView, kind: string): SectionView =>
  guide.sections.find((section) => section.kind === kind)!;

async function flag(id = propertyId): Promise<boolean> {
  const { rows } = await db.query<{ has_unpublished_changes: boolean }>(
    `SELECT has_unpublished_changes FROM guide WHERE property_id = $1`,
    [id],
  );
  return rows[0]!.has_unpublished_changes;
}

async function expectFlag(expected: boolean, id = propertyId): Promise<void> {
  expect(await flag(id)).toBe(expected);
  expect((await view(id)).hasUnpublishedChanges).toBe(expected);
}

async function addText(kind: string, text: string, id = propertyId): Promise<string> {
  const section = sectionOf(await view(id), kind);
  const added = await guideApi(
    ctx,
    team.owner,
    team,
    id,
    "POST",
    `/guide/sections/${section.id}/items`,
    { revision: section.revision, kind: "text", language: "es", doc: doc(text) },
  );
  expect(added.statusCode, added.body).toBe(201);
  return (added.json() as SectionWriteResult).item!.id;
}

async function editText(kind: string, itemId: string, text: string): Promise<void> {
  const section = sectionOf(await view(), kind);
  const edited = await api("PATCH", `/items/${itemId}`, {
    revision: section.revision,
    language: "es",
    doc: doc(text),
  });
  expect(edited.statusCode, edited.body).toBe(200);
}

async function publish(): Promise<number> {
  const check = (await api("GET", "/publish-check")).json() as PublishCheck;
  const published = await api("POST", "/publish", { expectedRevisionHash: check.revisionHash });
  expect(published.statusCode, published.body).toBe(201);
  return (published.json() as { versionNumber: number }).versionNumber;
}

async function order(sectionIds: string[]): Promise<void> {
  const ordered = await api("PUT", "/sections/order", { sectionIds });
  expect(ordered.statusCode, ordered.body).toBe(200);
}

async function setHidden(kind: string, hidden: boolean): Promise<void> {
  const section = sectionOf(await view(), kind);
  const patched = await api("PATCH", `/sections/${section.id}`, {
    revision: section.revision,
    hidden,
  });
  expect(patched.statusCode, patched.body).toBe(200);
}

describe("«Cambios sin publicar» from a real difference (spec 032c R8)", () => {
  let rulesItem: string;
  let version: number;

  it("stays clear on a guide that was never published", async () => {
    await addText("arrival", "Sigan el camino de piedra hasta la puerta azul.");
    rulesItem = await addText("house_rules", "Silencio desde las 10 pm.");
    await expectFlag(false);
    version = await publish();
    await expectFlag(false);
  });

  it("clears when a block moves down and back", async () => {
    const ids = (await view()).sections.map((section) => section.id);
    await order([ids[0]!, ids[2]!, ids[1]!, ...ids.slice(3)]);
    await expectFlag(true);
    await order(ids);
    await expectFlag(false);
  });

  it("clears when a text is edited and restored", async () => {
    await editText("house_rules", rulesItem, "Silencio desde las 11 pm.");
    await expectFlag(true);
    await editText("house_rules", rulesItem, "Silencio desde las 10 pm.");
    await expectFlag(false);
  });

  it("clears when an item is added and deleted", async () => {
    const added = await addText("checkout", "Dejen las llaves en la mesa.");
    await expectFlag(true);
    const section = sectionOf(await view(), "checkout");
    const deleted = await api("DELETE", `/items/${added}`, { revision: section.revision });
    expect(deleted.statusCode, deleted.body).toBe(200);
    await expectFlag(false);
  });

  it("clears when a block is hidden and shown", async () => {
    await setHidden("house_rules", true);
    await expectFlag(true);
    await setHidden("house_rules", false);
    await expectFlag(false);
  });

  it("keeps the version when unchanged content is published again", async () => {
    expect(await publish()).toBe(version);
    await expectFlag(false);
  });

  it("sets it for a real change, until the next publish", async () => {
    await editText("house_rules", rulesItem, "Silencio desde las 9 pm.");
    await expectFlag(true);
    expect(await publish()).toBe(version + 1);
    await expectFlag(false);
  });

  // #104 audit B1: an older write (the AI jobs before 032c, or a shared block whose publish
  // fan-out has since run) can leave the stored flag on while the draft equals what guests read.
  it("clears a stale flag when a manager opens the guide", async () => {
    await db.query(`UPDATE guide SET has_unpublished_changes = true WHERE property_id = $1`, [
      propertyId,
    ]);
    expect((await view()).hasUnpublishedChanges).toBe(false);
    expect(await flag()).toBe(false);
  });

  it("sets a stale cleared flag when a manager opens a guide that differs (032c F3)", async () => {
    await setHidden("wifi", true);
    await db.query(`UPDATE guide SET has_unpublished_changes = false WHERE property_id = $1`, [
      propertyId,
    ]);
    expect((await view()).hasUnpublishedChanges).toBe(true);
    expect(await flag()).toBe(true);
    await setHidden("wifi", false);
    expect(await flag()).toBe(false);
  });

  it("clears a stale flag when the same content is published again", async () => {
    await db.query(`UPDATE guide SET has_unpublished_changes = true WHERE property_id = $1`, [
      propertyId,
    ]);
    const check = (await api("GET", "/publish-check")).json() as PublishCheck;
    const published = await api("POST", "/publish", { expectedRevisionHash: check.revisionHash });
    expect(published.statusCode, published.body).toBe(201);
    expect((published.json() as { versionNumber: number }).versionNumber).toBe(version + 1);
    expect(await flag()).toBe(false);
  });
});

describe("a shared block's «cambios sin publicar» (spec 032c R8)", () => {
  let blockId: string;
  let itemId: string;

  const blocks = (suffix = "") => `/shared-blocks${suffix}`;
  const blockApi = (method: "GET" | "POST" | "PATCH" | "DELETE", suffix: string, body?: object) =>
    wsApi(ctx, team.owner, method, team.workspaceId, blocks(suffix), body);
  const block = async (): Promise<SharedBlockView> =>
    (await blockApi("GET", `/${blockId}`)).json() as SharedBlockView;

  it("follows the same rule against its published snapshot", async () => {
    const created = await blockApi("POST", "", { sectionKind: "parking", name: "Parqueo" });
    expect(created.statusCode, created.body).toBe(201);
    blockId = (created.json() as SharedBlockView).id;
    const added = await blockApi("POST", `/${blockId}/items`, {
      revision: 0,
      kind: "text",
      language: "es",
      doc: doc("Parqueo frente a la casa."),
    });
    expect(added.statusCode, added.body).toBe(201);
    itemId = (added.json() as SharedBlockView).items[0]!.id;
    expect((await blockApi("POST", `/${blockId}/publish`)).statusCode).toBe(200);
    expect((await block()).hasUnpublishedChanges).toBe(false);

    const edit = async (text: string) => {
      const response = await blockApi("PATCH", `/items/${itemId}`, {
        revision: (await block()).revision,
        language: "es",
        doc: doc(text),
      });
      expect(response.statusCode, response.body).toBe(200);
    };
    await edit("Parqueo detrás de la casa.");
    expect((await block()).hasUnpublishedChanges).toBe(true);
    await edit("Parqueo frente a la casa.");
    expect((await block()).hasUnpublishedChanges).toBe(false);

    const extra = await blockApi("POST", `/${blockId}/items`, {
      revision: (await block()).revision,
      kind: "text",
      language: "es",
      doc: doc("Hay espacio para dos carros."),
    });
    expect(extra.statusCode, extra.body).toBe(201);
    expect((await block()).hasUnpublishedChanges).toBe(true);
    const extraId = (extra.json() as SharedBlockView).items.find((item) => item.id !== itemId)!.id;
    const removed = await blockApi("DELETE", `/items/${extraId}`, {
      revision: (await block()).revision,
    });
    expect(removed.statusCode, removed.body).toBe(200);
    expect((await block()).hasUnpublishedChanges).toBe(false);
  });

  it("counts a translation that lands after the publish as a change to publish (032c Day 2)", async () => {
    // The worker stores a machine translation as current, with no write through the API.
    await db.query(
      `INSERT INTO guide_item_text (item_id, language, workspace_id, doc, text_length, origin, state)
       VALUES ($1, 'en', $2, $3, 25, 'machine', 'current')
       ON CONFLICT (item_id, language)
       DO UPDATE SET doc = EXCLUDED.doc, origin = 'machine', state = 'current', pending_reason = NULL`,
      [itemId, team.workspaceId, JSON.stringify(doc("Parking in front of the house."))],
    );
    const shared = (await view()).sharedBlocks.find((entry) => entry.id === blockId);
    expect(shared?.hasUnpublishedChanges).toBe(true);
    expect((await block()).hasUnpublishedChanges).toBe(true);
    const check = (await api("GET", "/publish-check")).json() as PublishCheck;
    expect(check.sharedHouses.map((entry) => entry.blockId)).toContain(blockId);

    // Publishing the house publishes the block with its translation.
    const published = await api("POST", "/publish", { expectedRevisionHash: check.revisionHash });
    expect(published.statusCode, published.body).toBe(201);
    expect((await block()).hasUnpublishedChanges).toBe(false);
    const live = await db.query<{ snapshot: unknown }>(
      `SELECT published_snapshot AS snapshot FROM shared_block WHERE id = $1`,
      [blockId],
    );
    expect(JSON.stringify(live.rows[0]?.snapshot)).toContain("Parking in front of the house.");
  });
});
