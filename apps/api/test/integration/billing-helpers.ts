import type { CardSaveStart } from "@guidesk/contracts";
import { expect, vi } from "vitest";
import type { systemQuery } from "./helpers.js";
import { api } from "./invitation-helpers.js";
import { wsApi, type Member, type TeamWorkspace } from "./property-helpers.js";
import { PORTAL_URL, type createTestApp } from "./test-app.js";

/**
 * Helpers for card billing (spec 034b): the owner's way through the simulated gateway's page.
 * Synthetic data and test cards only.
 */
type Ctx = Awaited<ReturnType<typeof createTestApp>>;
type Db = ReturnType<typeof systemQuery>;

export type TestCard = "approved" | "declined" | "no_answer";

/** A path and query on the portal's own origin, for `inject`. */
export const pathOf = (url: string): string => {
  expect(url.startsWith(`${PORTAL_URL}/`), url).toBe(true);
  return url.slice(PORTAL_URL.length);
};

/** Starts a card save and gives the gateway page's path. */
export async function startSave(ctx: Ctx, team: TeamWorkspace, locale = "es"): Promise<string> {
  const response = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/billing/card-saves", {
    locale,
  });
  expect(response.statusCode, response.body).toBe(201);
  return pathOf((response.json() as CardSaveStart).url);
}

/** Chooses a test card on the gateway's page: the signed return address. */
export async function chooseCard(ctx: Ctx, page: string, card: TestCard | "cancel") {
  const response = await ctx.fastify.inject({ method: "GET", url: `${page}&card=${card}` });
  expect(response.statusCode, response.body).toBe(303);
  return pathOf(String(response.headers.location));
}

/** Follows the return address as a member; gives `saved` or `failed`. */
export async function comeBack(ctx: Ctx, member: Pick<Member, "cookie"> | null, path: string) {
  const response = await api(ctx, "GET", path, member?.cookie);
  expect(response.statusCode, response.body).toBe(303);
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.headers["referrer-policy"]).toBe("no-referrer");
  const target = String(response.headers.location);
  expect(target).toMatch(/\/settings\/plan\?card=(saved|failed)$/);
  return target.split("card=")[1];
}

export async function saveCard(ctx: Ctx, team: TeamWorkspace, card: TestCard = "approved") {
  const page = await startSave(ctx, team);
  expect(await comeBack(ctx, team.owner, await chooseCard(ctx, page, card))).toBe("saved");
}

/** Forgets the day's card starts, so a file can save more than 5 cards. */
export async function resetStarts(db: Db): Promise<void> {
  await db.query(`DELETE FROM rate_limit_bucket WHERE key LIKE 'card-save:%'`);
}

/** Puts a house straight in the database, on a plan. */
export async function aHouse(
  db: Db,
  workspaceId: string,
  plan: "free" | "pro" | "business",
  name = "Casa Ensayo",
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, plan)
     VALUES ($1, $2, '{es}', 'needs_details', 'manual', $3) RETURNING id`,
    [workspaceId, name, plan],
  );
  return rows[0]!.id;
}

/** Runs with a clock past the 10 minutes of a fresh sign-in: step-up routes refuse the session. */
export async function afterStepUp<T>(run: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(Date.now() + 11 * 60_000));
  try {
    return await run();
  } finally {
    vi.useRealTimers();
  }
}
