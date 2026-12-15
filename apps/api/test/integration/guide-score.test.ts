import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuideView, SharedBlockView } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { guideApi, publishedGuide, type PublishedGuide } from "./guest-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032c US4 (T042, research R9, audit N2 on #102): the stored guide score, which the house
 * grid and «Guía sin terminar» read, matches the guide page after a shared block is published,
 * its houses change or it is deleted, and after a house fact changes. Each step first sets a stale
 * stored score, so only a refresh can make them match. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let almendro: PublishedGuide;
let guayabo: PublishedGuide;
let blockId: string;

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "guide-score");
  await db.query(`UPDATE workspace SET extra_property_plan = 'pro' WHERE id = $1`, [
    team.workspaceId,
  ]);
  almendro = await publishedGuide(ctx, team, { name: "Casa Almendro", skipShare: true });
  guayabo = await publishedGuide(ctx, team, { name: "Casa Guayabo", skipShare: true });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const blockApi = (method: "POST" | "PUT" | "DELETE", suffix: string, body?: object) =>
  wsApi(ctx, team.owner, method, team.workspaceId, `/shared-blocks${suffix}`, body);

async function stale(...houses: PublishedGuide[]): Promise<void> {
  await db.query(`UPDATE guide SET completeness = 1 WHERE property_id = ANY($1::uuid[])`, [
    houses.map((house) => house.propertyId),
  ]);
}

async function expectInStep(house: PublishedGuide): Promise<void> {
  const page = (
    await guideApi(ctx, team.owner, team, house.propertyId, "GET", "/guide")
  ).json() as GuideView;
  const { rows } = await db.query<{ completeness: number }>(
    `SELECT completeness FROM guide WHERE property_id = $1`,
    [house.propertyId],
  );
  expect(page.completeness).not.toBe(1);
  expect(rows[0]!.completeness).toBe(page.completeness);
}

describe("the stored guide score (spec 032c R9)", () => {
  it("follows a shared block's publish", async () => {
    const created = await blockApi("POST", "", { sectionKind: "house_rules", name: "Normas" });
    expect(created.statusCode, created.body).toBe(201);
    blockId = (created.json() as SharedBlockView).id;
    const added = await blockApi("POST", `/${blockId}/items`, {
      revision: 0,
      kind: "text",
      language: "es",
      doc: doc("No se permiten fiestas. Silencio desde las 10 pm."),
    });
    expect(added.statusCode, added.body).toBe(201);
    await stale(almendro, guayabo);
    expect((await blockApi("POST", `/${blockId}/publish`)).statusCode).toBe(200);
    await expectInStep(almendro);
    await expectInStep(guayabo);
  });

  it("follows a change of the block's houses", async () => {
    await stale(almendro, guayabo);
    const one = await blockApi("PUT", `/${blockId}/properties`, {
      propertyIds: [almendro.propertyId],
      allProperties: false,
    });
    expect(one.statusCode, one.body).toBe(200);
    await expectInStep(guayabo);

    await stale(guayabo);
    const both = await blockApi("PUT", `/${blockId}/properties`, {
      propertyIds: [almendro.propertyId, guayabo.propertyId],
      allProperties: false,
    });
    expect(both.statusCode, both.body).toBe(200);
    await expectInStep(guayabo);
  });

  it("follows the block's deletion", async () => {
    await stale(almendro, guayabo);
    const removed = await blockApi("DELETE", `/${blockId}`);
    expect(removed.statusCode, removed.body).toBe(204);
    await expectInStep(almendro);
    await expectInStep(guayabo);
  });

  it("follows a house fact that the score counts", async () => {
    // An imported house without a check-in time, then the host adds it.
    await db.query(`UPDATE property SET check_in_time = NULL WHERE id = $1`, [almendro.propertyId]);
    await stale(almendro);
    const patched = await wsApi(
      ctx,
      team.owner,
      "PATCH",
      team.workspaceId,
      `/properties/${almendro.propertyId}`,
      { checkInTime: "16:00" },
    );
    expect(patched.statusCode, patched.body).toBe(200);
    await expectInStep(almendro);
  });
});
