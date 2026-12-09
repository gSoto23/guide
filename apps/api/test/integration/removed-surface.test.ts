import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  exchange,
  guest,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Spec 025 (T082, AC-SEC-001): every API route of the removed features answers 404, for a signed-in
 * owner of the workspace and for a guest with a valid stay session. The list is
 * specs/025-simplification/contracts/removed-surface.md. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let published: PublishedGuide;
let guestCookie: string;

type Method = "GET" | "POST" | "PUT" | "DELETE";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "removed");
  published = await publishedGuide(ctx, team);
  const stayId = await addStay(ctx, team, published.propertyId, 1, 3);
  const link = await copyStayLink(ctx, team, published.propertyId, stayId);
  guestCookie = (await exchange(ctx, link.token)).cookie!;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const id = () => randomUUID();

describe("removed workspace routes (spec 025)", () => {
  const property = () => `/properties/${published.propertyId}`;
  const conversation = () => `${property()}/conversations/${id()}`;
  const routes: [string, Method, () => string, object?][] = [
    ["copilot run", "POST", () => `${property()}/copilot`, { conversationId: id() }],
    ["copilot result", "GET", () => `${property()}/copilot/${id()}`],
    ["inbox", "GET", () => "/inbox"],
    ["inbox suggestion dismiss", "POST", () => "/inbox/suggestions/dismiss", { key: "x" }],
    ["mark done", "POST", () => `${conversation()}/done`, {}],
    ["reopen", "POST", () => `${conversation()}/reopen`, {}],
    ["reject draft", "POST", () => `${conversation()}/drafts/${id()}/reject`, {}],
    ["take over", "PUT", () => `${conversation()}/takeover`, { active: true }],
    ["presence", "POST", () => `${conversation()}/presence`, {}],
    ["conversation list", "GET", () => `${property()}/conversations`],
    ["conversation", "GET", () => conversation()],
    ["send draft", "POST", () => `${conversation()}/drafts/${id()}/send`, { text: "Hola" }],
    ["host reply", "POST", () => `${conversation()}/replies`, { text: "Hola" }],
    ["property assistant settings", "GET", () => `${property()}/assistant`],
    ["property assistant settings save", "PUT", () => `${property()}/assistant`, { tone: "warm" }],
    ["workspace Explore", "GET", () => "/explore"],
    ["workspace Explore save", "PUT", () => "/explore", { visible: true }],
    ["property Explore", "GET", () => `${property()}/explore`],
    ["property Explore save", "PUT", () => `${property()}/explore`, { visible: true }],
    ["payouts", "GET", () => "/payouts"],
    ["payout onboarding", "POST", () => "/payouts/onboarding", {}],
    ["refund", "POST", () => `/payment-orders/${id()}/refunds`, { amount: 1 }],
    ["PMS connections", "GET", () => "/pms-connections"],
    ["PMS connect", "POST", () => "/pms-connections", { provider: "beds24", credential: "x" }],
    ["PMS listings", "GET", () => `/pms-connections/${id()}/listings`],
    ["PMS import", "POST", () => `/pms-connections/${id()}/imports`, { listingIds: ["1"] }],
    ["PMS refresh", "POST", () => `/pms-connections/${id()}/refresh`, {}],
    ["PMS disconnect", "DELETE", () => `/pms-connections/${id()}`],
    ["duplicate draft", "GET", () => `${property()}/duplicate-draft`],
  ];

  it.each(routes)("%s answers 404 for the owner", async (_name, method, path, payload) => {
    const response = await wsApi(ctx, team.owner, method, team.workspaceId, path(), payload);
    expect(response.statusCode, `${method} ${path()}: ${response.body}`).toBe(404);
  });
});

describe("removed payment provider routes (spec 025)", () => {
  const routes: [Method, string][] = [
    ["POST", "/api/v1/payments/events/simulated"],
    ["GET", "/api/v1/simulated-provider/checkout?order=x"],
    ["GET", "/api/v1/simulated-provider/onboarding?account=x"],
  ];

  it.each(routes)("%s %s answers 404", async (method, url) => {
    const response = await ctx.fastify.inject({
      method,
      url,
      headers: { origin: PORTAL_URL, "content-type": "application/json" },
      ...(method === "POST" ? { payload: {} } : {}),
    });
    expect(response.statusCode, response.body).toBe(404);
  });
});

describe("removed guest routes (spec 025)", () => {
  const routes: [string, "GET" | "POST", () => string][] = [
    ["Explore", "GET", () => `/api/v1/guest/guides/${published.publicId}/explore?lang=es`],
    [
      "experience link",
      "GET",
      () => `/api/v1/guest/guides/${published.publicId}/experiences/viator-1/go`,
    ],
    ["checkout", "POST", () => `/api/v1/guest/extras/requests/${id()}/checkout`],
  ];

  it.each(routes)("%s answers 404 with a valid stay session", async (_name, method, url) => {
    const response = await guest(ctx, method, url(), {
      cookie: guestCookie,
      ...(method === "POST" ? { payload: {} } : {}),
    });
    expect(response.statusCode, `${method} ${url()}: ${response.body}`).toBe(404);
  });
});
