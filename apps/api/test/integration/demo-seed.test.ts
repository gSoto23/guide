import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  AnalyticsSummary,
  GuideView,
  HostEarnings,
  SharedBlockProperties,
  ProviderBookingList,
  ProviderPurchases,
  ProviderStatementMonths,
} from "@guidesk/contracts";
import { guestPaysCrc, JOB_QUEUES } from "@guidesk/domain";
import type { DbHandle } from "@guidesk/db";
import type { ObjectStoragePort } from "@guidesk/integrations";
import type { Vault } from "@guidesk/vault";
import { DB_HANDLE } from "../../src/database/database.module.js";
import { StayLinkSecrets } from "../../src/guest/stay-link-secrets.js";
import { DEMO_HOLDING } from "../../src/demo/content.js";
import { DEMO_BUSINESSES } from "../../src/demo/network-content.js";
import {
  assertDemoAllowed,
  DemoSeedError,
  seedDemo,
  type DemoSeedResult,
} from "../../src/demo/seed.js";
import { VAULT } from "../../src/integrations/integrations.module.js";
import { JobQueueService } from "../../src/jobs/job-queue.service.js";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { staffAccount } from "./admin-helpers.js";
import { exchange, guest } from "./guest-helpers.js";
import { systemQuery, uniqueEmail } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { providerCall } from "./provider-helpers.js";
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
let deps: Parameters<typeof seedDemo>[0];
let owner: Member;
let staffUserId = "";
let result: DemoSeedResult;
let emailsBefore = 0;

async function memberOf(tag: string): Promise<Member> {
  const created = await newOwner(ctx, tag);
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [
    created.email,
  ]);
  return { email: created.email, cookie: created.cookie, userId: rows[0]!.id };
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  owner = await memberOf("demo-seed");
  deps = {
    db: ctx.app.get<DbHandle>(DB_HANDLE).db,
    vault: ctx.app.get<Vault>(VAULT),
    storage: ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE),
    jobs: ctx.app.get(JobQueueService),
  };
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

/** The network's own names: other files may add demo rows to the same database. */
const NETWORK_NAMES = DEMO_BUSINESSES.map((business) => business.name);

const networkCounts = () =>
  db.query<typeof DEMO_NETWORK_COUNTS>(
    `SELECT (SELECT count(*)::int FROM zone WHERE demo AND slug = 'demo') AS zones,
            (SELECT count(*)::int FROM business WHERE demo AND name = ANY($1)) AS businesses,
            (SELECT count(*)::int FROM souvenir s JOIN business b ON b.id = s.shop_id
              WHERE b.demo AND b.name = ANY($1)) AS souvenirs,
            (SELECT count(*)::int FROM business
              WHERE demo AND name = ANY($1) AND booking_whatsapp IS NOT NULL) AS numbers`,
    [NETWORK_NAMES],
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
  it("is a demo workspace of Pro houses, with the account as its only owner", async () => {
    expect(result.workspaceName).toBe("Demo · Guidesk");
    const { rows } = await db.query<{ demo: boolean; extra: string; age: number }>(
      `SELECT demo, extra_property_plan AS extra, extract(day FROM now() - created_at)::int AS age
         FROM workspace WHERE id = $1`,
      [result.workspaceId],
    );
    expect(rows[0]).toMatchObject({ demo: true, extra: "pro" });
    // Spec 034a: every demo house is on Pro.
    const plans = await db.query<{ plan: string }>(
      `SELECT DISTINCT plan FROM property WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(plans.rows).toEqual([{ plan: "pro" }]);
    expect(rows[0]!.age).toBeGreaterThanOrEqual(74);
    const members = await db.query<{ user_id: string; role: string }>(
      `SELECT user_id, role FROM membership WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(members.rows).toEqual([{ user_id: owner.userId, role: "owner" }]);
  });

  it("has three ready properties in Costa Rica with published bilingual guides and links", async () => {
    const rows = await properties();
    expect(rows.map((row) => [row.name, row.setup_status, row.time_zone])).toEqual([
      ["Casa Brisa", "ready", "America/Costa_Rica"],
      ["Casa Demo Completa", "ready", "America/Costa_Rica"],
      ["Loft Escazú", "ready", "America/Costa_Rica"],
    ]);
    const guides = await db.query<{ status: string; languages: string[]; sections: number }>(
      `SELECT g.status, v.languages, jsonb_array_length(v.snapshot->'sections') AS sections
         FROM guide g JOIN guide_version v ON v.id = g.published_version_id
        WHERE g.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(guides.rows).toHaveLength(3);
    for (const row of guides.rows) {
      expect(row).toMatchObject({ status: "published", languages: ["es", "en"] });
      expect(row.sections).toBe(9);
    }
    expect(result.properties.map((entry) => entry.guideUrl)).toEqual([
      expect.stringMatching(/^http:\/\/127\.0\.0\.1:3001\/g\/[a-z2-7]{26}$/),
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
    expect(rows[0]!.current).toBe(3);
    // One in each house, and Casa Demo Completa's three later ones (spec 037).
    expect(rows[0]!.upcoming).toBe(6);
    const links = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM stay_link WHERE workspace_id = $1 AND status = 'active'`,
      [result.workspaceId],
    );
    // Current and upcoming in each house, and Casa Demo Completa's last ended stay (spec 031b US4).
    expect(links.rows[0]!.n).toBe(7);
  });

  it("puts demo houses in the demo zone, and gives every stay a DEM code (spec 031b T015)", async () => {
    const { rows } = await db.query<{ latitude: number | null; slug: string | null }>(
      `SELECT p.latitude, z.slug FROM property p LEFT JOIN zone z ON z.id = p.zone_id
        WHERE p.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows).toHaveLength(3);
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
        WHERE b.demo AND b.name = ANY($2) ORDER BY b.name`,
      [owner.email, NETWORK_NAMES],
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
              (SELECT gate_code_field_id FROM property WHERE id = $1) AS door,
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
    expect(extras.rows[0]!.n).toBe(10);
    const statuses = await db.query<{ status: string }>(
      `SELECT DISTINCT status FROM service_request WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(statuses.rows.map((row) => row.status).sort()).toEqual([
      "cancelled",
      "confirmed",
      "declined",
      "expired",
      "host_cancelled",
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
      metadata: { properties: 3, stays: result.stays },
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
          properties: 3,
          stays: result.stays,
          businesses: 6,
          purchases: (await purchasesOf(result.workspaceId)).length,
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

const CR = "America/Costa_Rica";

/** The workspace's purchases with their invoice photos, by the purchase's day in Costa Rica. */
async function purchasesOf(workspaceId: string) {
  const { rows } = await db.query<{
    id: string;
    business_id: string;
    day: string;
    received_day: string;
    total_crc: number;
    guest_discount_bp: number;
    demo: boolean;
    photo_id: string;
    photo_status: string;
    declared_type: string;
    upload_key: string;
  }>(
    `SELECT pu.id, pu.business_id, pu.total_crc, pu.guest_discount_bp, pu.demo,
            (pu.device_time AT TIME ZONE '${CR}')::date::text AS day,
            (pu.received_at AT TIME ZONE '${CR}')::date::text AS received_day,
            ip.id AS photo_id, ip.status AS photo_status, ip.declared_type, ip.upload_key
       FROM purchase pu JOIN invoice_photo ip ON ip.id = pu.invoice_photo_id
      WHERE pu.workspace_id = $1 ORDER BY pu.device_time`,
    [workspaceId],
  );
  return rows;
}

describe("Casa Demo Completa, the test house (spec 031b US4, T027)", () => {
  const completa = async () =>
    (await properties()).find((row) => row.name === "Casa Demo Completa")!;

  /** A stay link's token, copied from the portal as staff would. */
  async function copiedToken(propertyId: string, stayId: string): Promise<string> {
    const copy = await wsApi(
      ctx,
      owner,
      "POST",
      result.workspaceId,
      `/properties/${propertyId}/share/stays/${stayId}/link`,
    );
    expect(copy.statusCode, copy.body).toBe(200);
    return (copy.json() as { url: string }).url.split("/s/")[1]!;
  }

  it("has a pin, a keybox with its code sealed, Wi-Fi and a check-in note", async () => {
    const house = await completa();
    const { rows } = await db.query<{
      access_method: string;
      check_in_note: string;
      wifi_network: string;
      latitude: number | null;
      lockbox_kind: string;
      lockbox_public: string | null;
      lockbox_sealed: Buffer;
      wifi_public: string;
    }>(
      `SELECT p.access_method, p.check_in_note, p.wifi_network, p.latitude,
              l.kind AS lockbox_kind, l.public_value AS lockbox_public,
              l.value_ciphertext AS lockbox_sealed, w.public_value AS wifi_public
         FROM property p
         JOIN restricted_value l ON l.id = p.lockbox_code_field_id
         JOIN restricted_value w ON w.id = p.wifi_password_field_id
        WHERE p.id = $1`,
      [house.id],
    );
    expect(rows[0]).toMatchObject({
      access_method: "keybox",
      wifi_network: "CasaDemoCompleta",
      lockbox_kind: "lockbox_code",
      lockbox_public: null,
      wifi_public: "DEMO-3333",
    });
    expect(rows[0]!.latitude).not.toBeNull();
    expect(rows[0]!.check_in_note).not.toContain("2580");
    expect(rows[0]!.lockbox_sealed.includes(Buffer.from("2580"))).toBe(false);
  });

  it("uses «Parqueo y transporte», published in both languages, with Casa Brisa", async () => {
    const blocks = await db.query<{
      id: string;
      status: string;
      has_unpublished_changes: boolean;
      published_snapshot: { items: { texts: Record<string, unknown> }[] };
    }>(
      `SELECT id, status, has_unpublished_changes, published_snapshot FROM shared_block
        WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(blocks.rows).toHaveLength(1);
    const block = blocks.rows[0]!;
    expect(block).toMatchObject({ status: "published", has_unpublished_changes: false });
    expect(block.published_snapshot.items.length).toBeGreaterThan(0);
    for (const item of block.published_snapshot.items) {
      expect(Object.keys(item.texts).sort()).toEqual(["en", "es"]);
    }
    const used = await wsApi(
      ctx,
      owner,
      "GET",
      result.workspaceId,
      `/shared-blocks/${block.id}/properties`,
    );
    expect(used.statusCode, used.body).toBe(200);
    const houses = used.json() as SharedBlockProperties;
    expect(houses.inherit.map((house) => house.name).sort()).toEqual([
      "Casa Brisa",
      "Casa Demo Completa",
    ]);
    expect(houses.exclude.map((house) => house.name)).toEqual(["Loft Escazú"]);
    // Each published guide carries the block's items only where the house uses it.
    const guides = await db.query<{ name: string; items: number }>(
      `SELECT p.name,
              (SELECT count(*)::int FROM jsonb_array_elements(v.snapshot->'sections') sec,
                      jsonb_array_elements(sec->'items') it
                WHERE it->>'sharedBlockId' = $2) AS items
         FROM property p JOIN guide g ON g.property_id = p.id
         JOIN guide_version v ON v.id = g.published_version_id
        WHERE p.workspace_id = $1 ORDER BY p.name`,
      [result.workspaceId, block.id],
    );
    const count = block.published_snapshot.items.length;
    expect(guides.rows).toEqual([
      { name: "Casa Brisa", items: count },
      { name: "Casa Demo Completa", items: count },
      { name: "Loft Escazú", items: 0 },
    ]);
  });

  it("opens its current stay link with the keybox code, and its ended one as ended", async () => {
    const house = await completa();
    const { rows } = await db.query<{
      stay_id: string;
      ended: boolean;
      link_id: string;
      data_key_id: string;
      token_ciphertext: Buffer;
    }>(
      `SELECT s.id AS stay_id, s.checkout_date <= current_date AS ended, l.id AS link_id,
              l.data_key_id, l.token_ciphertext
         FROM stay_link l JOIN stay s ON s.id = l.stay_id
        WHERE l.property_id = $1 AND l.status = 'active'
          AND s.check_in_date <= current_date`,
      [house.id],
    );
    const current = rows.find((row) => !row.ended)!;
    const ended = rows.find((row) => row.ended)!;
    const lockbox = await db.query<{ id: string; public_id: string }>(
      `SELECT p.lockbox_code_field_id AS id, gl.public_id
         FROM property p JOIN guide_link gl ON gl.property_id = p.id AND gl.status = 'active'
        WHERE p.id = $1`,
      [house.id],
    );
    const session = await exchange(ctx, await copiedToken(house.id, current.stay_id));
    expect(session.response.statusCode, session.response.body).toBe(200);
    const reveal = await guest(ctx, "POST", "/api/v1/guest/reveals", {
      payload: { publicId: lockbox.rows[0]!.public_id, fieldId: lockbox.rows[0]!.id },
      cookie: session.cookie!,
    });
    expect(reveal.statusCode, reveal.body).toBe(200);
    expect(reveal.json()).toEqual({ value: "2580" });

    // The portal copies no ended stay's link (stay_not_eligible): the guest still has the one
    // they were sent, unsealed here as the service does.
    const token = await ctx.app
      .get(StayLinkSecrets)
      .token(result.workspaceId, ended.link_id, ended.data_key_id, ended.token_ciphertext);
    const over = await exchange(ctx, token);
    expect(over.response.statusCode, over.response.body).toBe(200);
    expect(over.body.notice).toBe("ended");
    expect(over.setCookie).toBeNull();
  });

  it("has answered questions and questions without an answer", async () => {
    const house = await completa();
    const { rows } = await db.query<{ decision: string }>(
      `SELECT DISTINCT t.decision FROM agent_trace t
         JOIN conversation c ON c.id = t.conversation_id
        WHERE c.property_id = $1`,
      [house.id],
    );
    expect(rows.map((row) => row.decision).sort()).toEqual(["answered", "held"]);
  });

  it("covers every guide topic, in two published versions (spec 037 FR-003)", async () => {
    const house = await completa();
    const view = await wsApi(
      ctx,
      owner,
      "GET",
      result.workspaceId,
      `/properties/${house.id}/guide`,
    );
    expect(view.statusCode, view.body).toBe(200);
    const guideView = view.json() as GuideView;
    expect(guideView.missingTopics).toEqual([]);
    const kinds = await db.query<{ number: number; kinds: string[]; items: number }>(
      `SELECT v.number, count(*)::int AS items, array_agg(DISTINCT it->>'kind') AS kinds
         FROM guide_version v JOIN guide g ON g.id = v.guide_id,
              jsonb_array_elements(v.snapshot->'sections') sec,
              jsonb_array_elements(sec->'items') it
        WHERE g.property_id = $1 GROUP BY v.number ORDER BY v.number`,
      [house.id],
    );
    expect(kinds.rows.map((row) => row.number)).toEqual([1, 2]);
    expect(kinds.rows[1]!.items).toBe(kinds.rows[0]!.items + 1);
    expect(kinds.rows[1]!.kinds.sort()).toEqual([
      "fact",
      "image",
      "recommendation",
      "step",
      "text",
    ]);
  });

  it("gives its current guest today's points and a redemption (spec 037 FR-004)", async () => {
    const house = await completa();
    const { rows } = await db.query<{ source: string; points: number }>(
      `SELECT e.source, e.points FROM points_entry e
         JOIN benefit_code c ON c.id = e.benefit_code_id
         JOIN stay s ON s.id = c.stay_id
        WHERE s.property_id = $1 AND s.check_in_date <= current_date
          AND s.checkout_date > current_date
        ORDER BY e.points DESC`,
      [house.id],
    );
    expect(rows).toEqual([
      { source: "purchase", points: 45 },
      { source: "redemption", points: -25 },
    ]);
  });

  it("has a question saved in the guide, one discarded and one waiting (spec 037)", async () => {
    const house = await completa();
    const { rows } = await db.query<{ outcome: string; in_guide: boolean; n: number }>(
      `SELECT coalesce(r.outcome, 'pending') AS outcome, bool_and(i.id IS NOT NULL) AS in_guide,
              count(*)::int AS n
         FROM agent_trace t JOIN conversation c ON c.id = t.conversation_id
         LEFT JOIN question_resolution r ON r.trace_id = t.id
         LEFT JOIN guide_item i ON i.id = r.item_id AND i.section_id = r.section_id
        WHERE c.property_id = $1 AND t.decision = 'held'
        GROUP BY 1 ORDER BY 1`,
      [house.id],
    );
    expect(rows.map((row) => row.outcome)).toEqual(["discarded", "pending", "saved"]);
    expect(rows[2]!.in_guide).toBe(true);
  });

  it("hides its unpublished extra from the guest (spec 037 FR-003)", async () => {
    const house = await completa();
    const { rows } = await db.query<{ name: string; visible: boolean }>(
      `SELECT name->>'es' AS name, visible FROM extra WHERE property_id = $1 ORDER BY position`,
      [house.id],
    );
    expect(rows.filter((row) => !row.visible).map((row) => row.name)).toEqual([
      "Masaje en la terraza",
    ]);
    expect(rows).toHaveLength(5);
  });
});

describe("the demo's house data (spec 037 FR-005, FR-006)", () => {
  it("gives every house its check-in card, Wi-Fi, district and health center", async () => {
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT p.name, p.access_method, p.district_code, p.cover_alt IS NOT NULL AS alt,
              p.wifi_network IS NOT NULL AND p.wifi_password_field_id IS NOT NULL AS wifi,
              p.check_in_note IS NOT NULL AS note, p.health_center_name IS NOT NULL AS center,
              (SELECT kind FROM restricted_value r
                WHERE r.id = coalesce(p.gate_code_field_id, p.lockbox_code_field_id)) AS code
         FROM property p WHERE p.workspace_id = $1 ORDER BY p.name`,
      [result.workspaceId],
    );
    const filled = { alt: true, wifi: true, note: true, center: true };
    expect(rows).toEqual([
      {
        name: "Casa Brisa",
        access_method: "gate",
        district_code: "60111",
        code: "gate_code",
        ...filled,
      },
      {
        name: "Casa Demo Completa",
        access_method: "keybox",
        district_code: "60111",
        code: "lockbox_code",
        ...filled,
      },
      {
        name: "Loft Escazú",
        access_method: "reception",
        district_code: "10201",
        code: null,
        ...filled,
      },
    ]);
  });

  it("uses only a phone number nobody can have", async () => {
    const { rows } = await db.query<{ phone: string }>(
      `SELECT health_center_phone AS phone FROM property WHERE workspace_id = $1
       UNION SELECT whatsapp_number FROM workspace_contact WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows).toEqual([{ phone: "50600000000" }]);
  });
});

describe("the demo's photos (spec 031b US5, T029)", () => {
  it("stores each guide photo as an upload sent for processing, and places it", async () => {
    const storage = ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE);
    const media = await db.query<{
      id: string;
      kind: string;
      status: string;
      upload_status: string;
      object_key: string;
      declared_type: string;
    }>(
      `SELECT m.id, m.kind, m.status, u.status AS upload_status, u.object_key, u.declared_type
         FROM media_object m JOIN upload u ON u.id = m.upload_id
        WHERE m.workspace_id = $1`,
      [result.workspaceId],
    );
    // 3 covers, 9 block photos, 6 image items and 3 extras' photos, each stored once.
    expect(media.rows).toHaveLength(21);
    for (const row of media.rows) {
      expect(row).toMatchObject({
        kind: "image",
        status: "processing",
        upload_status: "received",
        declared_type: "image/webp",
      });
      expect(row.object_key.startsWith(`uploads/${result.workspaceId}/`)).toBe(true);
      expect(await storage.exists(row.object_key)).toBe(true);
    }
    const jobs = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND data->>'mediaId' = ANY($2)`,
      [JOB_QUEUES.mediaProcess, media.rows.map((row) => row.id)],
    );
    expect(jobs.rows[0]!.n).toBe(media.rows.length);

    const placed = await db.query<{
      covers: number;
      blocks: number;
      images: number;
      extras: number;
    }>(
      `SELECT (SELECT count(*)::int FROM property WHERE workspace_id = $1
                AND cover_media_id IS NOT NULL) AS covers,
              (SELECT count(DISTINCT cover_media_id)::int FROM guide_section
                WHERE workspace_id = $1) AS blocks,
              (SELECT count(*)::int FROM guide_item i JOIN guide_section s ON s.id = i.section_id
                JOIN guide g ON g.id = s.guide_id JOIN property p ON p.id = g.property_id
                WHERE p.workspace_id = $1 AND p.name = 'Casa Demo Completa' AND i.kind = 'image'
                  AND i.media_id IS NOT NULL) AS images,
              (SELECT count(*)::int FROM extra WHERE workspace_id = $1
                AND media_id IS NOT NULL) AS extras`,
      [result.workspaceId],
    );
    expect(placed.rows[0]).toEqual({ covers: 3, blocks: 9, images: 6, extras: 7 });
    // The published guide carries the block photos and the image items.
    const snapshot = await db.query<{ covers: number; images: number }>(
      `SELECT count(sec->>'coverMediaId')::int AS covers,
              sum((SELECT count(*) FROM jsonb_array_elements(sec->'items') it
                    WHERE it->>'kind' = 'image' AND it ? 'mediaId'))::int AS images
         FROM property p JOIN guide g ON g.property_id = p.id
         JOIN guide_version v ON v.id = g.published_version_id,
              jsonb_array_elements(v.snapshot->'sections') sec
        WHERE p.workspace_id = $1 AND p.name = 'Casa Demo Completa'`,
      [result.workspaceId],
    );
    expect(snapshot.rows[0]!.covers).toBeGreaterThanOrEqual(8);
    expect(snapshot.rows[0]!.images).toBe(6);
  });

  it("gives each network business three photos and each souvenir one, sent for processing", async () => {
    const storage = ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE);
    const images = await db.query<{
      id: string;
      business: string | null;
      position: number | null;
      status: string;
      upload_key: string;
      declared_type: string;
    }>(
      `SELECT i.id, b.name AS business, i.position, i.status, i.upload_key, i.declared_type
         FROM network_image i
         LEFT JOIN business b ON b.id = i.business_id
         LEFT JOIN souvenir s ON s.image_id = i.id
         LEFT JOIN business shop ON shop.id = s.shop_id
        WHERE (b.demo AND b.name = ANY($1)) OR (shop.demo AND shop.name = ANY($1))`,
      [NETWORK_NAMES],
    );
    expect(images.rows).toHaveLength(
      DEMO_NETWORK_COUNTS.businesses * 3 + DEMO_NETWORK_COUNTS.souvenirs,
    );
    for (const name of NETWORK_NAMES) {
      expect(
        images.rows
          .filter((row) => row.business === name)
          .map((row) => row.position)
          .sort(),
      ).toEqual([0, 1, 2]);
    }
    for (const row of images.rows) {
      expect(row.status).toBe("processing");
      expect(row.declared_type).toBe("image/webp");
      expect(await storage.exists(row.upload_key)).toBe(true);
    }
    const unpictured = await db.query(
      `SELECT s.id FROM souvenir s JOIN business b ON b.id = s.shop_id
        WHERE b.demo AND b.name = ANY($1) AND s.image_id IS NULL`,
      [NETWORK_NAMES],
    );
    expect(unpictured.rows).toEqual([]);
    const jobs = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND data->>'imageId' = ANY($2)`,
      [JOB_QUEUES.networkImageProcess, images.rows.map((row) => row.id)],
    );
    expect(jobs.rows[0]!.n).toBe(images.rows.length);
  });
});

describe("the demo's money and bookings (spec 031b US2, T020)", () => {
  it("records purchases over four months, each with a drawn invoice photo sent for processing", async () => {
    const rows = await purchasesOf(result.workspaceId);
    expect(rows.length).toBeGreaterThanOrEqual(20);
    expect(new Set(rows.map((row) => row.day.slice(0, 7))).size).toBeGreaterThanOrEqual(4);
    const storage = ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE);
    for (const row of rows) {
      expect(row.demo).toBe(true);
      // Dated by its own day everywhere: Analítica and the panel read when it arrived.
      expect(row.received_day).toBe(row.day);
      expect(row.photo_status).toBe("processing");
      expect(row.declared_type).toBe("image/jpeg");
      expect(await storage.exists(row.upload_key)).toBe(true);
    }
    const jobs = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND data->>'photoId' = ANY($2)`,
      [JOB_QUEUES.invoicePhotoProcess, rows.map((row) => row.photo_id)],
    );
    expect(jobs.rows[0]!.n).toBe(rows.length);
  });

  it("shows waiting, scheduled, rolling over and paid shares, one paid payout and the details' hint", async () => {
    const months = [
      ...new Set((await purchasesOf(result.workspaceId)).map((row) => row.day.slice(0, 7))),
    ];
    const statuses = new Set<string>();
    let paidCrc = 0;
    for (const month of months) {
      const response = await wsApi(
        ctx,
        owner,
        "GET",
        result.workspaceId,
        `/earnings?month=${month}`,
      );
      expect(response.statusCode, response.body).toBe(200);
      const view = response.json() as HostEarnings;
      expect(view.details?.hint).toBe("SINPE Móvil ···· 0000");
      for (const row of view.rows) {
        statuses.add(row.status);
        if (row.status === "paid") paidCrc += row.shareCrc;
      }
    }
    expect([...statuses]).toEqual(
      expect.arrayContaining(["waiting", "scheduled", "rolls_over", "paid"]),
    );
    const payouts = await db.query(
      `SELECT p.status, p.amount_crc, p.demo, b.status AS batch_status, b.demo AS batch_demo
         FROM payout p JOIN payout_batch b ON b.id = p.batch_id WHERE p.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(payouts.rows).toEqual([
      { status: "paid", amount_crc: paidCrc, demo: true, batch_status: "closed", batch_demo: true },
    ]);
  });

  it("counts the network on Analítica for 90 days by each purchase's day", async () => {
    const response = await wsApi(ctx, owner, "GET", result.workspaceId, "/analytics?period=90");
    expect(response.statusCode, response.body).toBe(200);
    const { network } = response.json() as AnalyticsSummary;
    const today = await db.query<{ day: string }>(
      `SELECT (now() AT TIME ZONE '${CR}')::date::text AS day`,
    );
    const from = new Date(`${today.rows[0]!.day}T12:00:00Z`);
    from.setUTCDate(from.getUTCDate() - 89);
    const all = await purchasesOf(result.workspaceId);
    const inPeriod = all.filter((row) => row.day >= from.toISOString().slice(0, 10));
    expect(inPeriod.length).toBeGreaterThan(0);
    // The oldest purchases, three and four months back, fall outside the 90 days.
    expect(inPeriod.length).toBeLessThan(all.length);
    const earned = await db.query<{ crc: number }>(
      `SELECT coalesce(sum(amount_crc), 0)::int AS crc FROM host_earning
        WHERE workspace_id = $1 AND (earned_at AT TIME ZONE '${CR}')::date >= $2::date`,
      [result.workspaceId, from.toISOString().slice(0, 10)],
    );
    expect(network).toEqual({
      purchases: inPeriod.length,
      salesCrc: inPeriod.reduce((sum, row) => sum + row.total_crc, 0),
      savedCrc: inPeriod.reduce(
        (sum, row) => sum + row.total_crc - guestPaysCrc(row.total_crc, row.guest_discount_bp),
        0,
      ),
      earningsCrc: earned.rows[0]!.crc,
    });
  });

  it("shows a demo business its purchases, bookings and statements in the panel", async () => {
    const statuses = new Set<string>();
    const shops = await db.query<{ id: string }>(`SELECT id FROM business WHERE demo`);
    for (const shop of shops.rows) {
      const months = await providerCall(
        ctx,
        owner.cookie,
        "GET",
        `/businesses/${shop.id}/statement/months`,
      );
      expect(months.statusCode, months.body).toBe(200);
      for (const item of (months.json() as ProviderStatementMonths).statements) {
        statuses.add(item.status);
      }
    }
    expect([...statuses]).toEqual(expect.arrayContaining(["paid", "sent", "overdue"]));

    const [first] = await purchasesOf(result.workspaceId);
    const day = await providerCall(
      ctx,
      owner.cookie,
      "GET",
      `/businesses/${first!.business_id}/purchases?day=${first!.day}`,
    );
    expect(day.statusCode, day.body).toBe(200);
    const listed = (day.json() as ProviderPurchases).purchases.find(
      (row) => row.purchaseId === first!.id,
    );
    // The invoice shows once the worker has scanned and processed it; here it is still queued.
    expect(listed).toMatchObject({ hasInvoice: false, correctableUntil: null, cancelled: false });

    // One booking in each state, each moved by whom the product lets move it. The moves share
    // the seed's transaction time, so they are compared as a sorted list.
    const bookings = await db.query<{ status: string; moves: string[] }>(
      `SELECT b.status,
              array_agg(coalesce(e.from_status, '') || '>' || e.to_status || ':' || e.actor
                        ORDER BY coalesce(e.from_status, '') || '>' || e.to_status || ':' || e.actor) AS moves
         FROM booking b
         JOIN benefit_code c ON c.id = b.code_id
         JOIN booking_event e ON e.booking_id = b.id
        WHERE c.workspace_id = $1 AND b.demo
        GROUP BY b.id, b.status`,
      [result.workspaceId],
    );
    expect(Object.fromEntries(bookings.rows.map((row) => [row.status, row.moves]))).toEqual({
      came: [">pending:guest", "confirmed>came:system", "pending>confirmed:access"],
      cancelled: [">pending:guest", "pending>cancelled:guest"],
      confirmed: [">pending:guest", "pending>confirmed:access"],
      declined: [">pending:guest", "pending>declined:access"],
      no_show: [">pending:guest", "confirmed>no_show:access", "pending>confirmed:access"],
      pending: [">pending:guest"],
      proposed: [">pending:guest", "pending>proposed:access"],
      unconfirmed: [">pending:guest", "pending>unconfirmed:system"],
    });
    expect(bookings.rows).toHaveLength(8);
    const listedBookings = await providerCall(
      ctx,
      owner.cookie,
      "GET",
      `/businesses/${first!.business_id}/bookings?view=past`,
    );
    expect(listedBookings.statusCode, listedBookings.body).toBe(200);
    expect((listedBookings.json() as ProviderBookingList).items).toBeInstanceOf(Array);
  });
});

describe("demo refusals (AC-SEC-001, AC-SEC-002, AC-SEC-008)", () => {
  const demoCount = async (userId: string) =>
    (
      await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM workspace w JOIN membership m ON m.workspace_id = w.id
          WHERE w.demo AND m.user_id = $1`,
        [userId],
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

  it("leaves no request for the worker to email the host about (spec 037 FR-009)", async () => {
    const { rows } = await db.query<{ made: number; unnoticed: number }>(
      `SELECT count(*)::int AS made, count(*) FILTER (WHERE notified_at IS NULL)::int AS unnoticed
         FROM service_request WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows[0]!.made).toBeGreaterThan(0);
    expect(rows[0]!.unnoticed).toBe(0);
  });

  it("leaves nothing behind when the run fails midway", async () => {
    const other = await memberOf("demo-half");
    await expect(
      seedDemo(deps, {
        email: other.email,
        guideUrl: GUIDE_URL,
        staffUserId,
        failAfterWorkspace: true,
      }),
    ).rejects.toThrow("forced failure");
    expect(await demoCount(other.userId)).toBe(0);
  });

  it("refuses a second demo for the account, until the first is deleted (spec 037 FR-002)", async () => {
    const other = await memberOf("demo-twice");
    const input = { email: other.email, guideUrl: GUIDE_URL, staffUserId };
    // Two clicks at once make one demo.
    const runs = await Promise.allSettled([seedDemo(deps, input), seedDemo(deps, input)]);
    expect(runs.map((run) => run.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(seedDemo(deps, input)).rejects.toMatchObject({ code: "demo_exists" });
    expect(await demoCount(other.userId)).toBe(1);

    await db.query(
      `UPDATE workspace SET status = 'pending_deletion', deleted_at = now(),
              purge_after = now() + interval '30 days'
        WHERE id = (SELECT workspace_id FROM membership m JOIN workspace w ON w.id = m.workspace_id
                     WHERE m.user_id = $1 AND w.demo)`,
      [other.userId],
    );
    const again = await seedDemo(deps, input);
    expect(again.workspaceName).toBe("Demo · Guidesk 2");
  }, 120_000);

  it("makes another account its own demo and leaves the first one alone", async () => {
    const other = await memberOf("demo-second");
    const second = await seedDemo(deps, { email: other.email, guideUrl: GUIDE_URL, staffUserId });
    expect(second.workspaceName).toBe("Demo · Guidesk");
    expect(second.workspaceId).not.toBe(result.workspaceId);
    const first = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM property WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(first.rows[0]!.n).toBe(3);
    // The network is made once (research R11): the second run finds it and adds nothing, photos
    // included.
    expect((await networkCounts()).rows[0]).toEqual(DEMO_NETWORK_COUNTS);
    const photos = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM network_image i JOIN business b ON b.id = i.business_id
        WHERE b.demo AND b.name = ANY($1)`,
      [NETWORK_NAMES],
    );
    expect(photos.rows[0]!.n).toBe(DEMO_NETWORK_COUNTS.businesses * 3);
    const guidePhotos = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM media_object WHERE workspace_id = $1`,
      [second.workspaceId],
    );
    expect(guidePhotos.rows[0]!.n).toBe(21);
    const owners = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM business_access a JOIN business b ON b.id = a.business_id
        WHERE b.demo AND a.email = lower($1)`,
      [other.email],
    );
    expect(owners.rows[0]!.n).toBe(6);
    // Statements both runs bill hold every purchase line in their totals; no batch is left open.
    const off = await db.query(
      `SELECT s.id FROM business_statement s
        WHERE s.demo AND (
          s.commission_crc <> (SELECT coalesce(sum(l.amount_crc), 0) FROM business_statement_line l
                                WHERE l.statement_id = s.id AND l.kind <> 'credit')
          OR s.purchases_count <> (SELECT count(*) FROM business_statement_line l
                                    WHERE l.statement_id = s.id AND l.kind = 'purchase'))`,
    );
    expect(off.rows).toEqual([]);
    const open = await db.query(`SELECT id FROM payout_batch WHERE demo AND status <> 'closed'`);
    expect(open.rows).toEqual([]);
    const firstPurchases = await purchasesOf(result.workspaceId);
    const secondPurchases = await purchasesOf(second.workspaceId);
    expect(secondPurchases.length).toBeGreaterThanOrEqual(20);

    // Spec 031b US6: a business's statement holds both runs' lines.
    const shared = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM business_statement s
        WHERE s.demo
          AND EXISTS (SELECT 1 FROM business_statement_line l WHERE l.statement_id = s.id
                        AND l.purchase_id = ANY($1::uuid[]))
          AND EXISTS (SELECT 1 FROM business_statement_line l WHERE l.statement_id = s.id
                        AND l.purchase_id = ANY($2::uuid[]))`,
      [firstPurchases.map((row) => row.id), secondPurchases.map((row) => row.id)],
    );
    expect(shared.rows[0]!.n).toBeGreaterThan(0);

    // Each workspace's «Ganancias» lists only its own purchases, month by month.
    for (const [member, workspaceId, own, others] of [
      [owner, result.workspaceId, firstPurchases, secondPurchases],
      [other, second.workspaceId, secondPurchases, firstPurchases],
    ] as const) {
      const ownIds = new Set(own.map((row) => row.id));
      const otherIds = new Set(others.map((row) => row.id));
      const listed: string[] = [];
      for (const month of new Set(own.map((row) => row.day.slice(0, 7)))) {
        const response = await wsApi(ctx, member, "GET", workspaceId, `/earnings?month=${month}`);
        expect(response.statusCode, response.body).toBe(200);
        listed.push(...(response.json() as HostEarnings).rows.map((row) => row.purchaseId));
      }
      expect(listed.length).toBeGreaterThan(0);
      expect(listed.every((id) => ownIds.has(id) && !otherIds.has(id))).toBe(true);
    }
  }, 120_000);
});
