import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuideView, SectionWriteResult } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { guideApi, publishedGuide, type PublishedGuide } from "./guest-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032b US1 (T006): the block photo, «Bienvenida y check-in» fixed first and always shown, and
 * the house's AI help in the builder's guide read, with the role matrix. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let house: PublishedGuide;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "builder");
  other = await seedTeam(ctx, db, "builder-otro");
  house = await publishedGuide(ctx, team, { name: "Casa Bloques" });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

async function view(): Promise<GuideView> {
  return (await guideApi(ctx, team.owner, team, house.propertyId, "GET", "/guide")).json();
}

async function image(workspaceId: string, status = "ready", kind = "image"): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `WITH prefix AS (SELECT 'media/' || $1::text || '/' || gen_random_uuid() || '/' AS p)
     INSERT INTO media_object (workspace_id, kind, status, object_prefix, variants)
     SELECT $1::uuid, $2, $3, p,
            jsonb_build_object('large', jsonb_build_object('key', p || 'large.webp'),
                               'small', jsonb_build_object('key', p || 'small.webp'))
       FROM prefix
     RETURNING id`,
    [workspaceId, kind, status],
  );
  return rows[0]!.id;
}

function patchSection(sectionId: string, body: object, member = team.owner) {
  return guideApi(
    ctx,
    member,
    team,
    house.propertyId,
    "PATCH",
    `/guide/sections/${sectionId}`,
    body,
  );
}

describe("the block photo (spec 032b R2)", () => {
  it("sets and clears a ready image of the workspace", async () => {
    const wifi = (await view()).sections.find((section) => section.kind === "wifi")!;
    const photo = await image(team.workspaceId);
    const set = await patchSection(wifi.id, { revision: wifi.revision, coverMediaId: photo });
    expect(set.statusCode).toBe(200);
    const result = set.json() as SectionWriteResult;
    expect(result.section.cover?.id).toBe(photo);
    expect(result.guide.hasUnpublishedChanges).toBe(true);

    const cleared = await patchSection(wifi.id, {
      revision: result.section.revision,
      coverMediaId: null,
    });
    expect((cleared.json() as SectionWriteResult).section.cover).toBeNull();
  });

  it("refuses another workspace's media, a video and a photo still processing", async () => {
    const wifi = (await view()).sections.find((section) => section.kind === "wifi")!;
    for (const media of [
      await image(other.workspaceId),
      await image(team.workspaceId, "ready", "video"),
      await image(team.workspaceId, "processing"),
    ]) {
      const response = await patchSection(wifi.id, {
        revision: wifi.revision,
        coverMediaId: media,
      });
      expect(response.statusCode).toBe(422);
      expect(response.json()).toMatchObject({ code: "invalid_media" });
    }
  });

  it("is published with the block", async () => {
    const parking = (await view()).sections.find((section) => section.kind === "parking")!;
    const photo = await image(team.workspaceId);
    await patchSection(parking.id, { revision: parking.revision, coverMediaId: photo });
    const preview = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "GET",
      "/guide/preview?source=draft",
    );
    expect(preview.statusCode).toBe(200);
    const { rows } = await db.query<{ cover: string | null }>(
      `SELECT cover_media_id AS cover FROM guide_section WHERE id = $1`,
      [parking.id],
    );
    expect(rows[0]?.cover).toBe(photo);
  });
});

describe("«Bienvenida y check-in» (spec 032b R3)", () => {
  it("stays first when the blocks are ordered", async () => {
    const ids = (await view()).sections.map((section) => section.id);
    const moved = [ids[1]!, ids[0]!, ...ids.slice(2)];
    const refused = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PUT",
      "/guide/sections/order",
      {
        sectionIds: moved,
      },
    );
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ code: "fixed_block" });

    const kept = [ids[0]!, ...ids.slice(1).reverse()];
    const ordered = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PUT",
      "/guide/sections/order",
      {
        sectionIds: kept,
      },
    );
    expect(ordered.statusCode).toBe(200);
    expect((ordered.json() as GuideView).sections.map((section) => section.id)).toEqual(kept);
  });

  it("cannot be hidden", async () => {
    const arrival = (await view()).sections.find((section) => section.kind === "arrival")!;
    const response = await patchSection(arrival.id, { revision: arrival.revision, hidden: true });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ code: "fixed_block" });
  });
});

describe("the builder's guide read", () => {
  it("carries the house's AI help this month", async () => {
    const { aiHelp } = await view();
    expect(aiHelp.used).toBe(0);
    expect(aiHelp.cap).toBeGreaterThan(0);
    expect(new Date(aiHelp.renewsAt).getUTCDate()).toBe(1);
  });

  it("lets an invitado read but not write, and keeps other workspaces out", async () => {
    const wifi = (await view()).sections.find((section) => section.kind === "wifi")!;
    const photo = await image(team.workspaceId);
    const asAgent = await patchSection(
      wifi.id,
      { revision: wifi.revision, coverMediaId: photo },
      team.agent,
    );
    expect(asAgent.statusCode).toBe(403);
    const read = await guideApi(ctx, team.agent, team, house.propertyId, "GET", "/guide");
    expect((read.json() as GuideView).canEdit).toBe(false);
    const outsider = await wsApi(
      ctx,
      other.owner,
      "PATCH",
      team.workspaceId,
      `/properties/${house.propertyId}/guide/sections/${wifi.id}`,
      { revision: wifi.revision, coverMediaId: photo },
    );
    expect(outsider.statusCode).toBe(404);
  });
});
