import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { WorkspaceAssistant } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Assistant settings timings (feature 007 T048, plan Performance Budget; spec 025 workspace only):
 * reading and saving the workspace's settings, p95 ≤ 300 ms at the origin over 20 requests each,
 * with instructions and chosen contacts in place.
 */
const RUNS = 20;

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "assistant-perf");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
}

describe("assistant settings timings (feature 007 plan)", () => {
  it("reads and saves the workspace's settings with p95 ≤ 300 ms", async () => {
    const reads: number[] = [];
    const writes: number[] = [];
    for (let index = 0; index < RUNS; index += 1) {
      let started = performance.now();
      const current = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/assistant");
      reads.push(performance.now() - started);
      expect(current.statusCode).toBe(200);
      const settings = current.json() as WorkspaceAssistant;
      const member = settings.members[0]!;
      started = performance.now();
      const saved = await wsApi(ctx, team.owner, "PUT", team.workspaceId, "/assistant", {
        version: settings.version,
        tone: index % 2 ? "formal" : "casual",
        contacts: { mode: "selected", memberIds: [member.id] },
        instructions: `Sugiere caminar a la playa (versión ${index}).`,
      });
      writes.push(performance.now() - started);
      expect(saved.statusCode, saved.body).toBe(200);
    }
    expect(percentile(reads, 95)).toBeLessThanOrEqual(300);
    expect(percentile(writes, 95)).toBeLessThanOrEqual(300);
  });
});
