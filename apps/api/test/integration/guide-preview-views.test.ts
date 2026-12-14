import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuidePreview } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { guideApi, publishedGuide, type PublishedGuide } from "./guest-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032b US2 (T012, research R7): the preview as each guest sees it. The stay link's view lists
 * the codes the check-in card shows, masked, and never their values; the other views list none.
 * Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let house: PublishedGuide;
const GATE = "582914";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "preview-views");
  other = await seedTeam(ctx, db, "preview-views-otro");
  house = await publishedGuide(ctx, team, { name: "Casa Vistas" });
  const gate = await guideApi(
    ctx,
    team.owner,
    team,
    house.propertyId,
    "POST",
    "/guide/locked-fields",
    {
      kind: "gate_code",
      label: "Portón",
      value: GATE,
    },
  );
  await db.query(
    `UPDATE property SET access_method = 'gate_keybox', gate_code_field_id = $1,
       lockbox_code_field_id = $2 WHERE id = $3`,
    [(gate.json() as { id: string }).id, house.lockboxId, house.propertyId],
  );
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const preview = (query: string, member = team.owner) =>
  guideApi(ctx, member, team, house.propertyId, "GET", `/guide/preview?source=draft&${query}`);

describe("the preview views (spec 032b R7)", () => {
  it("shows the stay link's check-in card with masked codes and no value", async () => {
    const response = await preview("view=stay");
    expect(response.statusCode, response.body).toBe(200);
    const body = response.json() as GuidePreview;
    expect(body.view).toBe("stay");
    expect(body.guidePublished).toBe(true);
    expect(body.checkIn).toMatchObject({ method: "gate_keybox" });
    expect(body.checkIn.codes).toEqual([
      { label: "Código de portón", masked: true },
      { label: "Código de caja de llaves", masked: true },
    ]);
    expect(response.body).not.toContain(GATE);
  });

  it("lists no codes for the house link or a visitor, and defaults to the house link", async () => {
    for (const query of ["view=property", "view=outside", "lang=es"]) {
      const body = (await preview(query)).json() as GuidePreview;
      expect(body.checkIn.codes, query).toEqual([]);
      expect(body.checkIn.checkInTime).not.toBeUndefined();
    }
    expect(((await preview("lang=es")).json() as GuidePreview).view).toBe("property");
    expect((await preview("view=guest")).statusCode).toBe(422);
  });

  it("lets an invitado look and keeps other workspaces out", async () => {
    expect((await preview("view=stay", team.agent)).statusCode).toBe(200);
    const outsider = await wsApi(
      ctx,
      other.owner,
      "GET",
      team.workspaceId,
      `/properties/${house.propertyId}/guide/preview?source=draft&view=stay`,
    );
    expect(outsider.statusCode).toBe(404);
  });
});
