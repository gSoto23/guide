import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuideView,
  PropertyDetail,
  PublishCheck,
  SectionView,
  SectionWriteResult,
  SharedBlockProperties,
} from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import {
  addItem,
  guideApi,
  publish,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032b US3 (T017, research R4): «Compartir con otras propiedades» moves a block's items into a
 * shared block for the chosen houses; the houses list rewrites who shows it; publishing any house
 * publishes the block and queues the fan-out; the publish check names the other houses; a copy
 * keeps its text; arrival, custom blocks, protected fields and the 50-block limit are refused.
 * Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let mango: PublishedGuide;
let ceiba: PublishedGuide;
let blockId: string;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "shared-houses");
  other = await seedTeam(ctx, db, "shared-houses-otro");
  await db.query(`UPDATE workspace SET extra_property_plan = 'pro' WHERE id = $1`, [
    team.workspaceId,
  ]);
  mango = await publishedGuide(ctx, team, { name: "Casa Mango", skipShare: true });
  ceiba = await publishedGuide(ctx, team, { name: "Casa Ceiba", skipShare: true });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const view = async (propertyId: string): Promise<GuideView> =>
  (await guideApi(ctx, team.owner, team, propertyId, "GET", "/guide")).json() as GuideView;
const sectionOf = (guide: GuideView, kind: string): SectionView =>
  guide.sections.find((section) => section.kind === kind)!;
const share = (
  propertyId: string,
  section: SectionView,
  propertyIds: string[],
  allProperties = false,
  member = team.owner,
) =>
  guideApi(ctx, member, team, propertyId, "POST", `/guide/sections/${section.id}/share`, {
    revision: section.revision,
    propertyIds,
    allProperties,
  });

describe("sharing a block with other houses (spec 032b US3)", () => {
  it("moves the block's items into a shared block for the chosen houses only", async () => {
    const rules = sectionOf(await view(mango.propertyId), "house_rules");
    const shared = await share(mango.propertyId, rules, [ceiba.propertyId]);
    expect(shared.statusCode, shared.body).toBe(201);
    const section = (shared.json() as SectionWriteResult).section;
    const items = section.items.filter((item) => item.sharedBlockId !== null);
    expect(items).toHaveLength(1);
    blockId = items[0]!.sharedBlockId!;

    const mangoView = await view(mango.propertyId);
    expect(mangoView.hasUnpublishedChanges).toBe(true);
    expect(mangoView.sharedBlocks).toContainEqual(
      expect.objectContaining({
        id: blockId,
        name: "Normas de la casa",
        houses: 2,
        allProperties: false,
        published: false,
        mode: "inherit",
      }),
    );
    // Casa Ceiba's draft shows it.
    expect(
      sectionOf(await view(ceiba.propertyId), "house_rules").items.some(
        (item) => item.sharedBlockId === blockId,
      ),
    ).toBe(true);
    const { rows } = await db.query<{ type: string }>(
      `SELECT type FROM security_event WHERE workspace_id = $1 AND type = 'shared_block.shared'`,
      [team.workspaceId],
    );
    expect(rows).toHaveLength(1);
  });

  it("names the other houses at publish, then publishes the block and queues the fan-out", async () => {
    const check = (
      await guideApi(ctx, team.owner, team, mango.propertyId, "GET", "/guide/publish-check")
    ).json() as PublishCheck;
    expect(check.sharedHouses).toEqual([
      { blockId, name: "Normas de la casa", houses: ["Casa Ceiba"] },
    ]);
    await publish(ctx, team, mango.propertyId);
    const { rows } = await db.query<{ status: string; changes: boolean; jobs: number }>(
      `SELECT b.status, b.has_unpublished_changes AS changes,
              (SELECT count(*)::int FROM pgboss.job j WHERE j.name = 'shared-block.publish'
                 AND j.data->>'sharedBlockId' = b.id::text) AS jobs
         FROM shared_block b WHERE b.id = $1`,
      [blockId],
    );
    expect(rows[0]).toEqual({ status: "published", changes: false, jobs: 1 });
    const snapshot = await db.query<{ snapshot: unknown }>(
      `SELECT v.snapshot FROM guide g JOIN guide_version v ON v.id = g.published_version_id
        WHERE g.property_id = $1`,
      [mango.propertyId],
    );
    expect(JSON.stringify(snapshot.rows[0]?.snapshot)).toContain(blockId);
    expect((await view(mango.propertyId)).hasUnpublishedChanges).toBe(false);
  });

  it("keeps a house's copy when the shared block changes (US3 #4)", async () => {
    const copied = await guideApi(
      ctx,
      team.owner,
      team,
      ceiba.propertyId,
      "POST",
      `/guide/shared-blocks/${blockId}/override`,
    );
    expect(copied.statusCode, copied.body).toBe(200);
    const block = (await view(mango.propertyId)).sharedBlocks.find(
      (entry) => entry.id === blockId,
    )!;
    const itemId = sectionOf(await view(mango.propertyId), "house_rules").items.find(
      (item) => item.sharedBlockId === blockId,
    )!.id;
    const edited = await wsApi(
      ctx,
      team.owner,
      "PATCH",
      team.workspaceId,
      `/shared-blocks/items/${itemId}`,
      {
        revision: block.revision,
        language: "en",
        doc: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "No parties." }] }],
        },
      },
    );
    expect(edited.statusCode, edited.body).toBe(200);
    const ceibaRules = JSON.stringify(sectionOf(await view(ceiba.propertyId), "house_rules"));
    expect(ceibaRules).toContain("Quiet hours start at 10 pm.");
    expect(ceibaRules).not.toContain("No parties.");
    expect(JSON.stringify(sectionOf(await view(mango.propertyId), "house_rules"))).toContain(
      "No parties.",
    );
  });

  it("leaves new houses out unless the block reaches all houses (US3 #5)", async () => {
    const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
      ...READY_FACTS,
      name: "Casa Nueva",
    });
    expect(created.statusCode, created.body).toBe(201);
    const fresh = (created.json() as PropertyDetail).id;
    expect(JSON.stringify(sectionOf(await view(fresh), "house_rules"))).not.toContain(blockId);

    // Ticking the new house shows it there; new houses get it from now on.
    const houses = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      `/shared-blocks/${blockId}/properties`,
      { propertyIds: [mango.propertyId, ceiba.propertyId, fresh], allProperties: true },
    );
    expect(houses.statusCode, houses.body).toBe(200);
    expect((houses.json() as SharedBlockProperties).allProperties).toBe(true);
    expect(JSON.stringify(sectionOf(await view(fresh), "house_rules"))).toContain(blockId);
  });

  it("refuses arrival, custom blocks, protected fields and the 50-block limit", async () => {
    const mangoView = await view(mango.propertyId);
    const arrival = await share(mango.propertyId, sectionOf(mangoView, "arrival"), []);
    expect(arrival.statusCode).toBe(422);
    expect(arrival.json()).toMatchObject({ code: "not_shareable", reason: "fixed_block" });
    const wifi = await share(mango.propertyId, sectionOf(mangoView, "wifi"), []);
    expect(wifi.json()).toMatchObject({ code: "not_shareable", reason: "locked_field" });

    const created = await guideApi(
      ctx,
      team.owner,
      team,
      mango.propertyId,
      "POST",
      "/guide/sections",
      {
        title: { es: "Piscina" },
      },
    );
    expect(created.statusCode, created.body).toBe(201);
    const custom = (created.json() as SectionWriteResult).section;
    const refused = await share(mango.propertyId, custom, []);
    expect(refused.json()).toMatchObject({ code: "not_shareable", reason: "custom" });

    await db.query(
      `INSERT INTO shared_block (workspace_id, section_kind, name, position)
       SELECT $1, 'amenities', 'Relleno ' || n, n FROM generate_series(1, 49) AS n`,
      [team.workspaceId],
    );
    const parking = await share(mango.propertyId, sectionOf(mangoView, "parking"), []);
    expect(parking.statusCode).toBe(422);
    expect(parking.json()).toMatchObject({ code: "shared_block_limit", limit: 50 });
    await db.query(`DELETE FROM shared_block WHERE workspace_id = $1 AND name LIKE 'Relleno %'`, [
      team.workspaceId,
    ]);
  });

  it("lets only managers share, and keeps other workspaces' houses out", async () => {
    await addItem(ctx, team, mango.propertyId, "parking", {
      kind: "text",
      language: "es",
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Parqueo al frente." }] }],
      },
    });
    const parking = sectionOf(await view(mango.propertyId), "parking");
    expect((await share(mango.propertyId, parking, [], false, team.agent)).statusCode).toBe(403);
    expect((await share(mango.propertyId, parking, [other.workspaceId])).statusCode).toBe(404);
    const foreign = await wsApi(
      ctx,
      other.owner,
      "POST",
      other.workspaceId,
      `/properties/${mango.propertyId}/guide/sections/${parking.id}/share`,
      { revision: parking.revision, propertyIds: [], allProperties: false },
    );
    expect(foreign.statusCode).toBe(404);
    const houses = await wsApi(
      ctx,
      team.agent,
      "PUT",
      team.workspaceId,
      `/shared-blocks/${blockId}/properties`,
      { propertyIds: [], allProperties: false },
    );
    expect(houses.statusCode).toBe(403);
  });

  it("reaches every house with «Todas las casas», and a restored house misses blocks shared while away (032b audit)", async () => {
    const links = async (block: string) =>
      (
        await db.query<{ count: number }>(
          `SELECT count(*)::int AS count FROM guide_shared_link WHERE shared_block_id = $1`,
          [block],
        )
      ).rows[0]!.count;
    // Casa Nueva, from the test above, is removed for a while.
    const away = (
      await db.query<{ id: string }>(
        `SELECT id FROM property WHERE workspace_id = $1 AND name = 'Casa Nueva'`,
        [team.workspaceId],
      )
    ).rows[0]!.id;
    await db.query(
      `UPDATE property SET status = 'removed', removed_at = now() - interval '1 minute',
              purge_after = now() + interval '29 days' WHERE id = $1`,
      [away],
    );

    // Shared with no other house ticked but «Todas»: no house is left out.
    const mangoView = await view(mango.propertyId);
    const all = await share(mango.propertyId, sectionOf(mangoView, "amenities"), [], true);
    expect(all.statusCode, all.body).toBe(201);
    const allBlock = (await view(mango.propertyId)).sharedBlocks.find(
      (block) => block.sectionKind === "amenities",
    )!.id;
    expect(await links(allBlock)).toBe(0);

    // Shared with Casa Mango only while Casa Ausente is away.
    const only = await share(mango.propertyId, sectionOf(mangoView, "parking"), []);
    expect(only.statusCode, only.body).toBe(201);
    const onlyBlock = (await view(mango.propertyId)).sharedBlocks.find(
      (block) => block.sectionKind === "parking",
    )!.id;
    expect(await links(onlyBlock)).toBeGreaterThan(0);

    const restored = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${away}/restore`,
    );
    expect(restored.statusCode, restored.body).toBe(200);
    const modeIn = async (propertyId: string, block: string) =>
      (await view(propertyId)).sharedBlocks.find((entry) => entry.id === block)?.mode;
    expect(await modeIn(away, onlyBlock)).toBe("exclude");
    expect(await modeIn(away, allBlock)).toBe("inherit");

    // Switching the block to «Todas» reaches every house, whatever was ticked.
    const widened = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      `/shared-blocks/${onlyBlock}/properties`,
      { propertyIds: [mango.propertyId], allProperties: true },
    );
    expect(widened.statusCode, widened.body).toBe(200);
    expect(await links(onlyBlock)).toBe(0);
    expect(await modeIn(away, onlyBlock)).toBe("inherit");
  });
});

// Staging, 2026-12-14: the house summary said «0% completa» beside the guide card's «10 %
// completa», because the stored score only moves with the guide's own edits.
describe("the house's score (staging check of 032b)", () => {
  it("shows the score now on the house, and opening the guide refreshes the stored one", async () => {
    await db.query(`UPDATE guide SET completeness = 0 WHERE property_id = $1`, [ceiba.propertyId]);
    const detail = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${ceiba.propertyId}`,
    );
    expect(detail.statusCode, detail.body).toBe(200);
    const live = (detail.json() as PropertyDetail).guide!.completeness;
    expect(live).toBeGreaterThan(0);

    const guideView = await view(ceiba.propertyId);
    expect(guideView.completeness).toBe(live);
    const stored = await db.query<{ completeness: number }>(
      `SELECT completeness FROM guide WHERE property_id = $1`,
      [ceiba.propertyId],
    );
    expect(stored.rows[0]?.completeness).toBe(live);
  });
});
