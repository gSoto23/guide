import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  CreatedExtraction,
  DocumentUpload,
  GuideView,
  InterviewView,
  PropertyDetail,
} from "@guidesk/contracts";
import { monthBounds } from "@guidesk/domain";
import { systemQuery } from "./helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The monthly AI-help cap per property (spec 027 FR-037, research R13, T049): an interview start
 * and each block redraft count once; at the cap both are refused with the renewal and nothing is
 * queued or taken from the daily limit; the first draft and the readings are not counted; a new
 * cap applies at once; and parallel requests never pass it. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let propertyId: string;
let cap: number;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "ai-help");
  await db.query(`UPDATE workspace SET extra_property_plan = 'pro' WHERE id = $1`, [
    team.workspaceId,
  ]);
  const { rows } = await db.query<{ cap: number }>(
    `SELECT ai_help_monthly_cap AS cap FROM network_setting WHERE id = 1`,
  );
  cap = rows[0]!.cap;
  propertyId = await createProperty("Casa Ayuda");
});

afterAll(async () => {
  await db.query(`UPDATE network_setting SET ai_help_monthly_cap = $1 WHERE id = 1`, [cap]);
  await db.close();
  await ctx.app.close();
});

async function createProperty(name: string): Promise<string> {
  const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
    ...READY_FACTS,
    name,
  });
  expect(created.statusCode, created.body).toBe(201);
  return (created.json() as PropertyDetail).id;
}

function call(method: "GET" | "POST", path: string, body?: object) {
  return wsApi(ctx, team.owner, method, team.workspaceId, path, body);
}

const startInterview = (property = propertyId) =>
  call("POST", `/properties/${property}/guide/interview`, {});

async function sectionOf(property: string, kind: string): Promise<string> {
  const view = (await call("GET", `/properties/${property}/guide`)).json() as GuideView;
  return view.sections.find((section) => section.kind === kind)!.id;
}

const redraft = (property: string, sectionId: string) =>
  call("POST", `/properties/${property}/guide/sections/${sectionId}/redraft`);

async function used(property = propertyId): Promise<number> {
  const { rows } = await db.query<{ used: number }>(
    `SELECT coalesce(sum(used), 0)::int AS used FROM ai_help_usage WHERE property_id = $1`,
    [property],
  );
  return rows[0]!.used;
}

async function setUsed(property: string, count: number): Promise<void> {
  await db.query(
    `INSERT INTO ai_help_usage (workspace_id, property_id, month, used) VALUES ($1, $2, $3, $4)
     ON CONFLICT (property_id, month) DO UPDATE SET used = EXCLUDED.used`,
    [team.workspaceId, property, monthBounds(new Date()).start.toISOString().slice(0, 10), count],
  );
}

async function draftJobs(sectionId: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM pgboss.job WHERE name = 'guide.draft' AND data->>'sectionId' = $1`,
    [sectionId],
  );
  return rows[0]!.count;
}

/**
 * The draft queue keeps one queued job per section (pg-boss `stately`, keyed by section), and no
 * worker runs here, so the earlier redrafts are cleared before checking that nothing is queued.
 */
async function clearQueuedRedrafts(): Promise<void> {
  await db.query(
    `DELETE FROM pgboss.job
      WHERE name = 'guide.draft' AND data->>'sectionId' IS NOT NULL AND state = 'created'`,
  );
}

async function usedToday(): Promise<number> {
  const limits = (await call("GET", "/guide-limits")).json() as { ai: { usedToday: number } };
  return limits.ai.usedToday;
}

describe("the AI-help cap (FR-037)", () => {
  it("does not count the first draft or the readings of a listing or a document", async () => {
    // Opening the guide starts the AI part of the first draft (feature 003 R16).
    expect((await call("GET", `/properties/${propertyId}/guide`)).statusCode).toBe(200);
    const extraction = await call("POST", "/extractions", {
      text: "Casa Ayuda\nUna casa tranquila cerca del río.",
    });
    expect(extraction.statusCode, extraction.body).toBe(201);
    const { extractionId } = extraction.json() as CreatedExtraction;
    expect((await call("POST", `/extractions/${extractionId}/submit`)).statusCode).toBe(202);
    const documents = await call("POST", `/properties/${propertyId}/guide/documents`, {
      files: [{ fileName: "manual.pdf", contentType: "application/pdf", size: 50_000 }],
    });
    expect(documents.statusCode, documents.body).toBe(201);
    const [upload] = documents.json() as DocumentUpload[];
    const completed = await call(
      "POST",
      `/properties/${propertyId}/guide/documents/${upload!.documentId}/complete`,
    );
    expect(completed.statusCode, completed.body).toBe(202);
    const { rows } = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ai_help_usage WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect(rows[0]!.count).toBe(0);
  });

  it("counts an interview start once, never its resumes", async () => {
    // Two starts at once (a double tap) give one session and one count.
    const [first, twin] = await Promise.all([startInterview(), startInterview()]);
    expect(first.statusCode, first.body).toBe(200);
    expect(twin.statusCode, twin.body).toBe(200);
    const { sessionId } = first.json() as InterviewView;
    expect((twin.json() as InterviewView).sessionId).toBe(sessionId);
    const resumed = await startInterview();
    expect((resumed.json() as InterviewView).sessionId).toBe(sessionId);
    expect(await used()).toBe(1);
    const finished = await call(
      "POST",
      `/properties/${propertyId}/guide/interview/${sessionId}/finish`,
    );
    expect(finished.statusCode, finished.body).toBe(200);
  });

  it("counts each block redraft", async () => {
    const wifi = await sectionOf(propertyId, "wifi");
    await clearQueuedRedrafts();
    const response = await redraft(propertyId, wifi);
    expect(response.statusCode, response.body).toBe(202);
    expect(await used()).toBe(2);
    expect(await draftJobs(wifi)).toBe(1);
  });

  it("refuses a block already waiting for its redraft and gives both counts back", async () => {
    const wifi = await sectionOf(propertyId, "wifi");
    expect(await draftJobs(wifi)).toBe(1);
    const before = { month: await used(), today: await usedToday() };
    const again = await redraft(propertyId, wifi);
    expect(again.statusCode, again.body).toBe(409);
    expect(again.json()).toMatchObject({ code: "already_queued" });
    expect({ month: await used(), today: await usedToday() }).toEqual(before);
    expect(await draftJobs(wifi)).toBe(1);
  });

  it("refuses at the cap with the renewal, queuing nothing and keeping the daily limit", async () => {
    await setUsed(propertyId, cap);
    const wifi = await sectionOf(propertyId, "wifi");
    await clearQueuedRedrafts();
    const before = await usedToday();
    const renewsAt = monthBounds(new Date()).resetsAt.toISOString();
    for (const refused of [await redraft(propertyId, wifi), await startInterview()]) {
      expect(refused.statusCode, refused.body).toBe(429);
      expect(refused.json()).toMatchObject({ code: "ai_help_limit_reached", cap, renewsAt });
      expect(Number(refused.headers["retry-after"])).toBeGreaterThan(0);
    }
    expect(await draftJobs(wifi)).toBe(0);
    const { rows } = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM interview_session s JOIN guide g ON g.id = s.guide_id
       WHERE g.property_id = $1 AND s.status = 'active'`,
      [propertyId],
    );
    expect(rows[0]!.count).toBe(0);
    expect(await usedToday()).toBe(before);
    expect(await used()).toBe(cap);
    // The rest of the guide keeps working.
    expect((await call("GET", `/properties/${propertyId}/guide`)).statusCode).toBe(200);
  });

  it("applies a raised cap at once", async () => {
    await db.query(`UPDATE network_setting SET ai_help_monthly_cap = $1 WHERE id = 1`, [cap + 1]);
    try {
      const wifi = await sectionOf(propertyId, "wifi");
      expect((await redraft(propertyId, wifi)).statusCode).toBe(202);
      expect(await used()).toBe(cap + 1);
      const refused = await redraft(propertyId, await sectionOf(propertyId, "parking"));
      expect(refused.statusCode).toBe(429);
      expect(refused.json()).toMatchObject({ cap: cap + 1 });
    } finally {
      await db.query(`UPDATE network_setting SET ai_help_monthly_cap = $1 WHERE id = 1`, [cap]);
    }
  });

  it("never passes the cap with a redraft of every block at once", async () => {
    const other = await createProperty("Casa Paralela");
    const view = (await call("GET", `/properties/${other}/guide`)).json() as GuideView;
    const sections = view.sections.filter((section) => section.kind !== "custom");
    expect(sections.length).toBeGreaterThanOrEqual(8);
    await setUsed(other, cap - 5);
    const responses = await Promise.all(sections.map((section) => redraft(other, section.id)));
    const codes = responses.map((response) => response.statusCode);
    expect(codes.filter((code) => code === 202)).toHaveLength(5);
    expect(codes.filter((code) => code === 429)).toHaveLength(sections.length - 5);
    expect(await used(other)).toBe(cap);
  });
});
