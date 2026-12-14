import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { PropertyDetail } from "@guidesk/contracts";
import { monthBounds } from "@guidesk/domain";
import { systemQuery } from "./helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Leer el anuncio» in the builder (spec 032b US4, T021, research R5): a finished extraction fills
 * the house's listing content and its guide's draft for review, spends one AI help, clears the
 * pasted text, and replaces only unreviewed listing items. At the cap nothing changes. Another
 * workspace's or a used extraction is refused. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let propertyId: string;
let cap: number;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "listing-apply");
  other = await seedTeam(ctx, db, "listing-apply-otro");
  const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
    ...READY_FACTS,
    name: "Casa Anuncio",
  });
  propertyId = (created.json() as PropertyDetail).id;
  const { rows } = await db.query<{ cap: number }>(
    `SELECT ai_help_monthly_cap AS cap FROM network_setting WHERE id = 1`,
  );
  cap = rows[0]!.cap;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const apply = (extractionRequestId: string, member = team.owner, workspaceId = team.workspaceId) =>
  wsApi(ctx, member, "POST", workspaceId, `/properties/${propertyId}/listing-content/apply`, {
    extractionRequestId,
    contentItems: [
      { kind: "description", body: "Casa con vista al mar, a dos cuadras de la playa." },
      { kind: "house_rules", body: "No se permiten fiestas." },
    ],
  });

async function extraction(workspaceId = team.workspaceId): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO extraction_request (workspace_id, status, input_text)
     VALUES ($1, 'succeeded', 'Texto del anuncio de prueba') RETURNING id`,
    [workspaceId],
  );
  return rows[0]!.id;
}

async function used(): Promise<number> {
  const { rows } = await db.query<{ used: number }>(
    `SELECT coalesce(sum(used), 0)::int AS used FROM ai_help_usage WHERE property_id = $1`,
    [propertyId],
  );
  return rows[0]!.used;
}

async function listingItems(reviewed: boolean): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM guide_item i JOIN guide_section s ON s.id = i.section_id
       JOIN guide g ON g.id = s.guide_id
      WHERE g.property_id = $1 AND i.source = 'listing'
        AND (i.reviewed_at IS NOT NULL) = $2`,
    [propertyId, reviewed],
  );
  return rows[0]!.count;
}

async function addListingItem(reviewed: boolean): Promise<void> {
  await db.query(
    `INSERT INTO guide_item (workspace_id, section_id, kind, position, source, source_language,
                             reviewed_at)
     SELECT g.workspace_id, s.id, 'text', 90, 'listing', 'es', CASE WHEN $2 THEN now() END
       FROM guide g JOIN guide_section s ON s.guide_id = g.id AND s.kind = 'house_rules'
      WHERE g.property_id = $1`,
    [propertyId, reviewed],
  );
}

describe("«Leer el anuncio» (spec 032b US4)", () => {
  it("fills the listing content and the draft, spending one AI help", async () => {
    await addListingItem(false);
    await addListingItem(true);
    const before = await used();
    const id = await extraction();
    const applied = await apply(id);
    expect(applied.statusCode, applied.body).toBe(202);
    expect(await used()).toBe(before + 1);

    const content = await db.query<{ kind: string; source: string }>(
      `SELECT kind, source FROM listing_content WHERE property_id = $1 ORDER BY kind`,
      [propertyId],
    );
    expect(content.rows).toEqual([
      { kind: "description", source: "listing_text" },
      { kind: "house_rules", source: "listing_text" },
    ]);
    const used_ = await db.query<{ property_id: string; input_text: string | null }>(
      `SELECT property_id, input_text FROM extraction_request WHERE id = $1`,
      [id],
    );
    expect(used_.rows[0]).toEqual({ property_id: propertyId, input_text: null });
    // Unreviewed listing items give way; reviewed ones stay.
    expect(await listingItems(false)).toBe(0);
    expect(await listingItems(true)).toBe(1);
    const jobs = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM pgboss.job j JOIN guide g ON g.id::text = j.data->>'guideId'
        WHERE j.name = 'guide.draft' AND g.property_id = $1 AND j.data->>'sectionId' IS NULL`,
      [propertyId],
    );
    expect(jobs.rows[0]!.count).toBeGreaterThan(0);
  });

  it("refuses a used extraction and another workspace's", async () => {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM extraction_request WHERE property_id = $1 LIMIT 1`,
      [propertyId],
    );
    const again = await apply(rows[0]!.id);
    expect(again.statusCode).toBe(409);
    const foreign = await apply(await extraction(other.workspaceId));
    expect(foreign.statusCode).toBe(404);
  });

  it("uses an extraction once when two applies arrive together (032b audit)", async () => {
    const before = await used();
    const id = await extraction();
    const statuses = (await Promise.all([apply(id), apply(id)])).map((reply) => reply.statusCode);
    expect(statuses.sort()).toEqual([202, 409]);
    expect(await used()).toBe(before + 1);
  });

  it("changes nothing at the month's cap (429 with the renewal)", async () => {
    await db.query(
      `INSERT INTO ai_help_usage (workspace_id, property_id, month, used) VALUES ($1, $2, $3, $4)
       ON CONFLICT (property_id, month) DO UPDATE SET used = EXCLUDED.used`,
      [team.workspaceId, propertyId, monthBounds(new Date()).start.toISOString().slice(0, 10), cap],
    );
    const id = await extraction();
    const refused = await apply(id);
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: "ai_help_limit_reached", cap });
    const still = await db.query<{ property_id: string | null }>(
      `SELECT property_id FROM extraction_request WHERE id = $1`,
      [id],
    );
    expect(still.rows[0]!.property_id).toBeNull();
    await db.query(`DELETE FROM ai_help_usage WHERE property_id = $1`, [propertyId]);
  });

  it("lets only managers apply, and keeps other workspaces out", async () => {
    const id = await extraction();
    expect((await apply(id, team.agent)).statusCode).toBe(403);
    expect((await apply(id, other.owner, other.workspaceId)).statusCode).toBe(404);
  });
});
