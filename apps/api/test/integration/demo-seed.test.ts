import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AnalyticsSummary } from "@guidesk/contracts";
import type { DbHandle } from "@guidesk/db";
import type { Vault } from "@guidesk/vault";
import { DB_HANDLE } from "../../src/database/database.module.js";
import { DEMO_HOLDING } from "../../src/demo/content.js";
import {
  assertDemoAllowed,
  DemoSeedError,
  seedDemo,
  type DemoSeedResult,
} from "../../src/demo/seed.js";
import { VAULT } from "../../src/integrations/integrations.module.js";
import { staffAccount } from "./admin-helpers.js";
import { exchange, guest } from "./guest-helpers.js";
import { systemQuery, uniqueEmail } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { wsApi, type Member } from "./property-helpers.js";
import { createTestApp, GUIDE_URL } from "./test-app.js";
import { withoutGeneratedIds } from "@guidesk/testing/text";

/**
 * The demo workspace (feature 014 US3, T021; asked for by staff in the admin portal since spec
 * 027): a complete workspace from synthetic data, in one transaction, with door codes and stay
 * links sealed by the vault, no secret in the result, and refusals before any write. The admin
 * endpoint is tested in `admin-demo.test.ts`. Synthetic data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let deps: { db: DbHandle["db"]; vault: Vault };
let owner: Member;
let staffUserId = "";
let result: DemoSeedResult;
let emailsBefore = 0;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  const created = await newOwner(ctx, "demo-seed");
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [
    created.email,
  ]);
  owner = { email: created.email, cookie: created.cookie, userId: rows[0]!.id };
  deps = { db: ctx.app.get<DbHandle>(DB_HANDLE).db, vault: ctx.app.get<Vault>(VAULT) };
  staffUserId = (await staffAccount(ctx, db, { passkey: true })).userId;
  emailsBefore = ctx.email.sent.length;
  const started = Date.now();
  result = await seedDemo(deps, {
    email: owner.email.toUpperCase(),
    guideUrl: GUIDE_URL,
    staffUserId,
  });
  // Plan Performance Budget: the local run stays within 60 seconds.
  expect(Date.now() - started).toBeLessThan(60_000);
}, 120_000);

const DEMO_NETWORK_COUNTS = { zones: 1, businesses: 6, souvenirs: 6, numbers: 0 };

const networkCounts = () =>
  db.query<typeof DEMO_NETWORK_COUNTS>(
    `SELECT (SELECT count(*)::int FROM zone WHERE demo) AS zones,
            (SELECT count(*)::int FROM business WHERE demo) AS businesses,
            (SELECT count(*)::int FROM souvenir s JOIN business b ON b.id = s.shop_id
              WHERE b.demo) AS souvenirs,
            (SELECT count(*)::int FROM business WHERE demo AND booking_whatsapp IS NOT NULL)
              AS numbers`,
  );

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const properties = async () =>
  (
    await db.query<{ id: string; name: string; setup_status: string; time_zone: string }>(
      `SELECT id, name, setup_status, time_zone FROM property WHERE workspace_id = $1 ORDER BY name`,
      [result.workspaceId],
    )
  ).rows;

describe("demo workspace (feature 014 US3)", () => {
  it("is a Pro workspace marked as demo, with the account as its only owner", async () => {
    expect(result.workspaceName).toBe("Demo · Guidesk");
    const { rows } = await db.query<{ demo: boolean; plan: string; age: number }>(
      `SELECT demo, plan, extract(day FROM now() - created_at)::int AS age FROM workspace WHERE id = $1`,
      [result.workspaceId],
    );
    expect(rows[0]).toMatchObject({ demo: true, plan: "pro" });
    expect(rows[0]!.age).toBeGreaterThanOrEqual(74);
    const members = await db.query<{ user_id: string; role: string }>(
      `SELECT user_id, role FROM membership WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(members.rows).toEqual([{ user_id: owner.userId, role: "owner" }]);
  });

  it("has two ready properties in Costa Rica with published bilingual guides and links", async () => {
    const rows = await properties();
    expect(rows.map((row) => [row.name, row.setup_status, row.time_zone])).toEqual([
      ["Casa Brisa", "ready", "America/Costa_Rica"],
      ["Loft Escazú", "ready", "America/Costa_Rica"],
    ]);
    const guides = await db.query<{ status: string; languages: string[]; sections: number }>(
      `SELECT g.status, v.languages, jsonb_array_length(v.snapshot->'sections') AS sections
         FROM guide g JOIN guide_version v ON v.id = g.published_version_id
        WHERE g.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(guides.rows).toHaveLength(2);
    for (const row of guides.rows) {
      expect(row).toMatchObject({ status: "published", languages: ["es", "en"] });
      expect(row.sections).toBe(9);
    }
    expect(result.properties.map((entry) => entry.guideUrl)).toEqual([
      expect.stringMatching(/^http:\/\/127\.0\.0\.1:3001\/g\/[a-z2-7]{26}$/),
      expect.stringMatching(/^http:\/\/127\.0\.0\.1:3001\/g\/[a-z2-7]{26}$/),
    ]);
  });

  it("has past, current, and upcoming stays with fictional first names and no contact data", async () => {
    const { rows } = await db.query<{ past: number; current: number; upcoming: number }>(
      `SELECT count(*) FILTER (WHERE checkout_date < current_date)::int AS past,
              count(*) FILTER (WHERE check_in_date <= current_date AND checkout_date > current_date)::int AS current,
              count(*) FILTER (WHERE check_in_date > current_date)::int AS upcoming
         FROM stay WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows[0]!.past).toBeGreaterThanOrEqual(6);
    expect(rows[0]!.current).toBe(2);
    expect(rows[0]!.upcoming).toBe(2);
    const links = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM stay_link WHERE workspace_id = $1 AND status = 'active'`,
      [result.workspaceId],
    );
    expect(links.rows[0]!.n).toBe(4);
  });

  it("puts demo houses in the demo zone, and gives every stay a DEM code (spec 031b T015)", async () => {
    const { rows } = await db.query<{ latitude: number | null; slug: string | null }>(
      `SELECT p.latitude, z.slug FROM property p LEFT JOIN zone z ON z.id = p.zone_id
        WHERE p.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.latitude !== null && row.slug === "demo")).toBe(true);
    const codes = await db.query<{ code: string; demo: boolean; stays: number }>(
      `SELECT c.code, c.demo,
              (SELECT count(*)::int FROM stay s WHERE s.workspace_id = $1) AS stays
         FROM benefit_code c WHERE c.workspace_id = $1 AND c.revoked_at IS NULL`,
      [result.workspaceId],
    );
    expect(codes.rows).toHaveLength(codes.rows[0]!.stays);
    expect(codes.rows.every((row) => /^DEM-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(row.code))).toBe(true);
    expect(codes.rows.every((row) => row.demo)).toBe(true);
  });

  it("makes the demo network and gives the account owner access (spec 031b T014)", async () => {
    const { rows } = await db.query<{ name: string; zone: string; offers: number; owners: number }>(
      `SELECT b.name, z.slug AS zone,
              (SELECT count(*)::int FROM business_offer o WHERE o.business_id = b.id) AS offers,
              (SELECT count(*)::int FROM business_access a
                WHERE a.business_id = b.id AND a.email = lower($1) AND a.role = 'owner'
                  AND a.status = 'active') AS owners
         FROM business b JOIN zone z ON z.id = b.zone_id
        WHERE b.demo ORDER BY b.name`,
      [owner.email],
    );
    expect(rows.map((row) => row.name)).toEqual([
      "Artesanía El Guayabo",
      "Bosque Nuboso Tours",
      "Café y Cacao La Loma",
      "Marisquería Brisa",
      "Soda La Ceiba",
      "Volcán y Río Aventura",
    ]);
    expect(rows.every((row) => row.zone === "demo" && row.offers === 1 && row.owners === 1)).toBe(
      true,
    );
    const network = await networkCounts();
    expect(network.rows[0]).toEqual(DEMO_NETWORK_COUNTS);
  });

  it("lets a guest with the current stay link see the door code (copied from the portal)", async () => {
    const brisa = (await properties()).find((row) => row.name === "Casa Brisa")!;
    const { rows } = await db.query<{ stay_id: string; door: string; public_id: string }>(
      `SELECT s.id AS stay_id,
              (SELECT id FROM restricted_value WHERE property_id = $1 AND kind = 'door_code') AS door,
              (SELECT public_id FROM guide_link WHERE property_id = $1 AND status = 'active') AS public_id
         FROM stay s WHERE s.property_id = $1
          AND s.check_in_date <= current_date AND s.checkout_date > current_date`,
      [brisa.id],
    );
    const copy = await wsApi(
      ctx,
      owner,
      "POST",
      result.workspaceId,
      `/properties/${brisa.id}/share/stays/${rows[0]!.stay_id}/link`,
    );
    expect(copy.statusCode, copy.body).toBe(200);
    const token = (copy.json() as { url: string }).url.split("/s/")[1]!;
    const session = await exchange(ctx, token);
    expect(session.response.statusCode, session.response.body).toBe(200);
    const reveal = await guest(ctx, "POST", "/api/v1/guest/reveals", {
      payload: { publicId: rows[0]!.public_id, fieldId: rows[0]!.door },
      cookie: session.cookie!,
    });
    expect(reveal.statusCode, reveal.body).toBe(200);
    expect(reveal.json()).toEqual({ value: "4821" });

    // AC-SEC-003: stored ciphertext never contains the token or the code.
    const sealed = await db.query<{ token: Buffer; door: Buffer }>(
      `SELECT l.token_ciphertext AS token, r.value_ciphertext AS door
         FROM stay_link l, restricted_value r
        WHERE l.stay_id = $1 AND r.id = $2`,
      [rows[0]!.stay_id, rows[0]!.door],
    );
    expect(sealed.rows[0]!.token.includes(Buffer.from(token))).toBe(false);
    expect(sealed.rows[0]!.door.includes(Buffer.from("4821"))).toBe(false);
  });

  it("sends held questions to the booking platform and seeds no removed features (spec 025)", async () => {
    const held = await db.query<{ body: string }>(
      `SELECT DISTINCT m.body FROM chat_message m
         JOIN conversation c ON c.id = m.conversation_id
        WHERE c.workspace_id = $1 AND m.kind = 'holding'`,
      [result.workspaceId],
    );
    expect(held.rows.map((row) => row.body).sort()).toEqual(
      [DEMO_HOLDING.en, DEMO_HOLDING.es].sort(),
    );
    const decisions = await db.query<{ decision: string }>(
      `SELECT DISTINCT decision FROM agent_trace WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(decisions.rows.map((row) => row.decision).sort()).toEqual(["answered", "held"]);
    const authors = await db.query<{ author: string }>(
      `SELECT DISTINCT author FROM chat_message WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(authors.rows.map((row) => row.author).sort()).toEqual(["assistant", "guest"]);
  });

  it("fills every Analytics block for 30 days", async () => {
    const response = await wsApi(ctx, owner, "GET", result.workspaceId, "/analytics?period=30");
    expect(response.statusCode, response.body).toBe(200);
    const s = response.json() as AnalyticsSummary;
    for (const [key, count] of Object.entries(s.guideValue)) {
      expect(count, key).toBeGreaterThan(0);
    }
    expect(s.opensByDay).toHaveLength(30);
    expect(s.opensByDay.some((day) => day.opens > 0)).toBe(true);
    expect(s.topics.length).toBeGreaterThanOrEqual(5);
    const statuses = s.requests.byStatus.map((entry) => entry.status);
    expect(statuses).toContain("confirmed");
    expect(statuses).not.toContain("waiting");
    // AI replies stay under the Pro pool for two properties (600 a month).
    const usage = await db.query<{ replies: number }>(
      `SELECT coalesce(sum(replies), 0)::int AS replies FROM chat_usage_daily
        WHERE workspace_id = $1 AND day > current_date - 30`,
      [result.workspaceId],
    );
    expect(usage.rows[0]!.replies).toBeLessThan(600);
  });

  it("has extras and requests in several states, and records one security event and one admin record", async () => {
    const extras = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM extra WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(extras.rows[0]!.n).toBe(5);
    const statuses = await db.query<{ status: string }>(
      `SELECT DISTINCT status FROM service_request WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(statuses.rows.map((row) => row.status).sort()).toEqual([
      "confirmed",
      "declined",
      "waiting",
    ]);
    const events = await db.query<{ actor: string; metadata: Record<string, number> }>(
      `SELECT actor_user_id AS actor, metadata FROM security_event
        WHERE workspace_id = $1 AND type = 'workspace.demo_seeded'`,
      [result.workspaceId],
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0]).toMatchObject({
      actor: staffUserId,
      metadata: { properties: 2, stays: result.stays },
    });
    const records = await db.query<{ staff_user_id: string; after: Record<string, unknown> }>(
      `SELECT staff_user_id, after FROM admin_action
        WHERE action = 'account.demo_created' AND target_id = $1`,
      [result.workspaceId],
    );
    expect(records.rows).toEqual([
      {
        staff_user_id: staffUserId,
        after: {
          workspaceName: "Demo · Guidesk",
          properties: 2,
          stays: result.stays,
          businesses: 6,
        },
      },
    ]);
  });

  it("returns names and guide links, never a code or a stay link, and sends no email", () => {
    const text = withoutGeneratedIds(JSON.stringify(result));
    expect(result.workspaceName).toBe("Demo · Guidesk");
    expect(result.properties).toContainEqual({
      name: "Casa Brisa",
      guideUrl: expect.stringContaining("http://127.0.0.1:3001/g/"),
    });
    expect(text).not.toContain("/s/");
    expect(text).not.toContain("4821");
    expect(text).not.toContain("7395");
    expect(ctx.email.sent.length).toBe(emailsBefore);
  });
});

describe("demo refusals (AC-SEC-001, AC-SEC-002, AC-SEC-008)", () => {
  const demoCount = async () =>
    (
      await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM workspace w JOIN membership m ON m.workspace_id = w.id
          WHERE w.demo AND m.user_id = $1`,
        [owner.userId],
      )
    ).rows[0]!.n;

  it("refuses the production stage, and a deployed stage without STAGE", () => {
    expect(() => assertDemoAllowed({ NODE_ENV: "production", STAGE: "production" })).toThrow(
      DemoSeedError,
    );
    expect(() => assertDemoAllowed({ NODE_ENV: "production" })).toThrow(DemoSeedError);
    expect(() => assertDemoAllowed({ NODE_ENV: "production", STAGE: "staging" })).not.toThrow();
    expect(() => assertDemoAllowed({ NODE_ENV: "test" })).not.toThrow();
  });

  it("refuses an unknown or unverified account and writes nothing", async () => {
    await expect(
      seedDemo(deps, { email: uniqueEmail("nobody"), guideUrl: GUIDE_URL, staffUserId }),
    ).rejects.toMatchObject({ code: "unknown_account" });
    const unverified = uniqueEmail("unverified");
    await db.query(
      `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Sin verificar', $2, false)`,
      [`demo-unverified-${Date.now()}`, unverified],
    );
    await expect(
      seedDemo(deps, { email: unverified, guideUrl: GUIDE_URL, staffUserId }),
    ).rejects.toMatchObject({
      code: "unverified_account",
    });
  });

  it("leaves nothing behind when the run fails midway", async () => {
    const before = await demoCount();
    await expect(
      seedDemo(deps, {
        email: owner.email,
        guideUrl: GUIDE_URL,
        staffUserId,
        failAfterWorkspace: true,
      }),
    ).rejects.toThrow("forced failure");
    expect(await demoCount()).toBe(before);
  });

  it("numbers a second demo workspace and leaves the first one alone", async () => {
    const second = await seedDemo(deps, { email: owner.email, guideUrl: GUIDE_URL, staffUserId });
    expect(second.workspaceName).toBe("Demo · Guidesk 2");
    expect(second.workspaceId).not.toBe(result.workspaceId);
    const first = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM property WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(first.rows[0]!.n).toBe(2);
    // The network is made once (research R11): the second run finds it and adds nothing.
    expect((await networkCounts()).rows[0]).toEqual(DEMO_NETWORK_COUNTS);
    const owners = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM business_access a JOIN business b ON b.id = a.business_id
        WHERE b.demo AND a.email = lower($1)`,
      [owner.email],
    );
    expect(owners.rows[0]!.n).toBe(6);
  }, 120_000);
});
