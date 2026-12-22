import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type {
  AnalyticsSummary,
  AuditPage,
  AuditPurchaseRow,
  GuideView,
  HostEarnings,
  ProviderBookingList,
  ProviderPurchases,
  ProviderStatementMonths,
  SharedBlockProperties,
} from "@guidesk/contracts";
import { guestPaysCrc, JOB_QUEUES } from "@guidesk/domain";
import { replyLimit, workspaceLimitInputs, type DbHandle } from "@guidesk/db";
import type { ObjectStoragePort } from "@guidesk/integrations";
import { startTestDatabase, type TestDatabase } from "@guidesk/testing";
import { withoutGeneratedIds } from "@guidesk/testing/text";
import type { Vault } from "@guidesk/vault";
import { DB_HANDLE } from "../../src/database/database.module.js";
import { RequestDb } from "../../src/database/request-db.js";
import { StayLinkSecrets } from "../../src/guest/stay-link-secrets.js";
import { GuideViewService } from "../../src/guides/guide-view.service.js";
import { VAULT } from "../../src/integrations/integrations.module.js";
import { JobQueueService } from "../../src/jobs/job-queue.service.js";
import { SEED_HOLDING } from "../../src/seed/content.js";
import { SEED_BUSINESSES, SEED_OWNED_BUSINESS } from "../../src/seed/network-content.js";
import { FORMER_CASHIER_EMAIL } from "../../src/seed/network.js";
import {
  assertSeedAllowed,
  SeedError,
  seedStage,
  type SeedInput,
  type SeedResult,
} from "../../src/seed/seed.js";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { exchange, guest } from "./guest-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { providerCall } from "./provider-helpers.js";
import { wsApi, type Member } from "./property-helpers.js";
import { createTestApp, GUIDE_URL } from "./test-app.js";

/**
 * The seed command (spec 039 US2, T027; from feature 014 US3 and spec 031b): three existing
 * accounts get a lived-in stage from synthetic data in one transaction, with door codes and stay
 * links sealed by the vault, no secret in the result, and refusals before any write. It runs on a
 * database of its own: the seed's zone covers most of Costa Rica, where other files place their
 * houses. Synthetic data only.
 */
let database: TestDatabase;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let deps: Parameters<typeof seedStage>[0];
let host: Member;
let seller: Member;
let staff: { email: string; userId: string; cookie: string };
let result: SeedResult;
let emailsBefore = 0;
let emailsAfter = 0;

/** A verified account with no workspace, as one the reset kept (sign-up would make a workspace). */
async function account(tag: string): Promise<{ email: string; userId: string }> {
  const email = uniqueEmail(tag);
  const userId = `${tag}-${randomUUID()}`;
  await db.query(
    `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Cuenta de prueba', $2, true)`,
    [userId, email],
  );
  return { email, userId };
}

const inputFor = (
  accounts: { host: string; business: string },
  extra: Partial<SeedInput> = {},
): SeedInput => ({
  hostEmail: accounts.host,
  businessEmail: accounts.business,
  guideUrl: GUIDE_URL,
  ...extra,
});

const count = async (sql: string, values: unknown[] = []) =>
  (await db.query<{ n: number }>(sql, values)).rows[0]!.n;

/** What a refused or failed run must leave untouched. */
const footprint = async () => ({
  users: await count(`SELECT count(*)::int AS n FROM "user"`),
  workspaces: await count(`SELECT count(*)::int AS n FROM workspace`),
  zones: await count(`SELECT count(*)::int AS n FROM zone`),
  businesses: await count(`SELECT count(*)::int AS n FROM business`),
  accesses: await count(`SELECT count(*)::int AS n FROM business_access`),
});

beforeAll(async () => {
  database = await startTestDatabase();
  ctx = await createTestApp(database.url);
  db = systemQuery(database.url);
  const requestDb = ctx.app.get(RequestDb);
  const views = ctx.app.get(GuideViewService);
  deps = {
    db: ctx.app.get<DbHandle>(DB_HANDLE).db,
    vault: ctx.app.get<Vault>(VAULT),
    storage: ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE),
    jobs: ctx.app.get(JobQueueService),
    score: (tx, workspaceId, propertyId) =>
      requestDb.run(tx, () => views.liveCompleteness(workspaceId, propertyId)),
  };
  // R4: the host's account doesn't exist yet, so the seed makes it; the business one does.
  const hostEmail = uniqueEmail("seed-host");
  const shopAccount = await account("seed-shop");
  // Staff's part is the master administrator's (R4).
  const staffMember = await staffAccount(ctx, db, { passkey: true });
  await db.query(`UPDATE "user" SET is_master = true WHERE id = $1`, [staffMember.userId]);
  staff = { email: staffMember.email, userId: staffMember.userId, cookie: staffMember.cookie };
  const accounts = { host: hostEmail.toUpperCase(), business: shopAccount.email };

  // FR-018: a run that fails midway leaves nothing, so the same accounts can be seeded next.
  const before = await footprint();
  await expect(seedStage(deps, inputFor(accounts, { failAfterWorkspace: true }))).rejects.toThrow(
    "forced failure",
  );
  expect(await footprint()).toEqual(before);

  emailsBefore = ctx.email.sent.length;
  const started = Date.now();
  result = await seedStage(deps, inputFor(accounts));
  // Plan Performance Budget: the local run stays within 60 seconds.
  expect(Date.now() - started).toBeLessThan(60_000);
  emailsAfter = ctx.email.sent.length;
  const { rows: created } = await db.query<{ id: string }>(
    `SELECT id FROM "user" WHERE email = $1`,
    [hostEmail],
  );
  host = { email: hostEmail, userId: created[0]!.id, cookie: await signIn(ctx, hostEmail) };
  seller = { ...shopAccount, cookie: await signIn(ctx, shopAccount.email) };
}, 300_000);

afterAll(async () => {
  await db?.close();
  await ctx?.app.close();
  await database?.stop();
});

const NETWORK_NAMES = SEED_BUSINESSES.map((business) => business.name).sort();

const properties = async () =>
  (
    await db.query<{ id: string; name: string; setup_status: string; time_zone: string }>(
      `SELECT id, name, setup_status, time_zone FROM property WHERE workspace_id = $1 ORDER BY name`,
      [result.workspaceId],
    )
  ).rows;

const house = async (name: string) => (await properties()).find((row) => row.name === name)!;

describe("the seeded stage (spec 039 US2)", () => {
  it("makes a missing account verified, with no password, staff role or workspace of its own (R4)", async () => {
    expect(result.created).toEqual({ host: true, business: false });
    const { rows } = await db.query<{
      email: string;
      name: string;
      email_verified: boolean;
      is_staff: boolean | null;
      is_master: boolean;
      credentials: number;
      workspaces: number;
    }>(
      `SELECT email, name, email_verified, is_staff, is_master,
              (SELECT count(*)::int FROM account a WHERE a.user_id = u.id) AS credentials,
              (SELECT count(*)::int FROM membership m WHERE m.user_id = u.id) AS workspaces
         FROM "user" u WHERE id = ANY($1) ORDER BY email`,
      [[host.userId, seller.userId]],
    );
    expect(rows).toHaveLength(2);
    const made = rows.find((row) => row.email === host.email)!;
    expect(made).toMatchObject({
      name: "Anfitrión de prueba",
      email_verified: true,
      is_master: false,
      credentials: 0,
      // «Casas de prueba» and the public example's «Guía de ejemplo» (spec 039, design D5).
      workspaces: 2,
    });
    expect(rows.every((row) => row.is_staff !== true && !row.is_master)).toBe(true);
    // The master is still the only one, and the seed's staff work is theirs.
    const masters = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE is_master`);
    expect(masters.rows).toEqual([{ id: staff.userId }]);
  });

  it("gives the host one workspace of three houses, one on each plan", async () => {
    expect(result.workspaceName).toBe("Casas de prueba");
    const { rows } = await db.query<{ extra: string; age: number; note: string }>(
      `SELECT extra_property_plan AS extra, plan_note AS note,
              extract(day FROM now() - created_at)::int AS age
         FROM workspace WHERE id = $1`,
      [result.workspaceId],
    );
    expect(rows[0]).toMatchObject({ extra: "pro", note: "Loft Escazú pasa a Business." });
    expect(rows[0]!.age).toBeGreaterThanOrEqual(74);
    const members = await db.query<{ user_id: string; role: string }>(
      `SELECT user_id, role FROM membership WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(members.rows).toEqual([{ user_id: host.userId, role: "owner" }]);
    const plans = await db.query<{ name: string; plan: string }>(
      `SELECT name, plan FROM property WHERE workspace_id = $1 ORDER BY name`,
      [result.workspaceId],
    );
    expect(plans.rows).toEqual([
      { name: "Casa Brisa", plan: "pro" },
      { name: "Casa Prueba Completa", plan: "free" },
      { name: "Loft Escazú", plan: "business" },
    ]);
  });

  it("records each house's days on each plan and staff's two changes (FR-014)", async () => {
    const { rows } = await db.query<{ name: string; plans: string[]; days: number[] }>(
      `SELECT p.name, array_agg(c.plan ORDER BY c.day) AS plans,
              array_agg(((now() AT TIME ZONE 'America/Costa_Rica')::date - c.day) ORDER BY c.day) AS days
         FROM property_plan_change c JOIN property p ON p.id = c.property_id
        WHERE c.workspace_id = $1 AND c.active_after GROUP BY p.name ORDER BY p.name`,
      [result.workspaceId],
    );
    expect(rows).toEqual([
      { name: "Casa Brisa", plans: ["free", "pro"], days: [75, 40] },
      { name: "Casa Prueba Completa", plans: ["free"], days: [75] },
      { name: "Loft Escazú", plans: ["pro", "business"], days: [75, 20] },
    ]);
    const changes = await db.query<{ staff_user_id: string; after: { note: string } }>(
      `SELECT staff_user_id, after FROM admin_action
        WHERE action = 'account.plan_changed' AND target_id = $1 ORDER BY created_at`,
      [result.workspaceId],
    );
    expect(changes.rows.map((row) => [row.staff_user_id, row.after.note])).toEqual([
      [staff.userId, "Casa Brisa pasa a Pro."],
      [staff.userId, "Loft Escazú pasa a Business."],
    ]);
  });

  it("has three ready houses in Costa Rica with published bilingual guides and links", async () => {
    const rows = await properties();
    expect(rows.map((row) => [row.name, row.setup_status, row.time_zone])).toEqual([
      ["Casa Brisa", "ready", "America/Costa_Rica"],
      ["Casa Prueba Completa", "ready", "America/Costa_Rica"],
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

  it("stores each guide's score as the guide screen computes it, below 100 for one (FR-017)", async () => {
    const stored = await db.query<{ property_id: string; completeness: number }>(
      `SELECT property_id, completeness FROM guide WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    for (const row of stored.rows) {
      const view = await wsApi(
        ctx,
        host,
        "GET",
        result.workspaceId,
        `/properties/${row.property_id}/guide`,
      );
      expect(view.statusCode, view.body).toBe(200);
      expect((view.json() as GuideView).completeness).toBe(row.completeness);
    }
    const scores = result.properties.map((entry) => entry.score);
    expect(stored.rows.map((row) => row.completeness).sort()).toEqual([...scores].sort());
    expect(Math.min(...scores)).toBeLessThan(100);
    expect(result.properties.find((entry) => entry.name === "Casa Prueba Completa")!.score).toBe(
      100,
    );
  });

  it("has a video and a PDF in Casa Prueba Completa, and unpublished changes in the loft (FR-013)", async () => {
    const files = await db.query<{ kind: string; declared_type: string; status: string }>(
      `SELECT DISTINCT i.kind, u.declared_type, m.status
         FROM guide_item i JOIN media_object m ON m.id = i.media_id JOIN upload u ON u.id = m.upload_id
        WHERE i.workspace_id = $1 AND i.kind IN ('video', 'document')`,
      [result.workspaceId],
    );
    expect(files.rows.sort((a, b) => a.kind.localeCompare(b.kind))).toEqual([
      { kind: "document", declared_type: "application/pdf", status: "processing" },
      { kind: "video", declared_type: "video/mp4", status: "processing" },
    ]);
    const published = await db.query<{ name: string; kinds: string[] }>(
      `SELECT p.name, array_agg(DISTINCT it->>'kind') AS kinds
         FROM property p JOIN guide g ON g.property_id = p.id
         JOIN guide_version v ON v.id = g.published_version_id,
              jsonb_array_elements(v.snapshot->'sections') sec,
              jsonb_array_elements(sec->'items') it
        WHERE p.workspace_id = $1 AND it->>'kind' IN ('video', 'document')
        GROUP BY p.name`,
      [result.workspaceId],
    );
    expect(published.rows).toEqual([
      { name: "Casa Prueba Completa", kinds: ["document", "video"] },
    ]);
    const flags = await db.query<{ name: string; unpublished: boolean }>(
      `SELECT p.name, g.has_unpublished_changes AS unpublished
         FROM guide g JOIN property p ON p.id = g.property_id
        WHERE g.workspace_id = $1 ORDER BY p.name`,
      [result.workspaceId],
    );
    expect(flags.rows).toEqual([
      { name: "Casa Brisa", unpublished: false },
      { name: "Casa Prueba Completa", unpublished: false },
      { name: "Loft Escazú", unpublished: true },
    ]);
  });

  it("puts steps, the video and the PDF in one published block of Casa Prueba Completa", async () => {
    const { rows } = await db.query<{ kind: string; kinds: string[] }>(
      `SELECT sec->>'kind' AS kind, array_agg(DISTINCT it->>'kind' ORDER BY it->>'kind') AS kinds
         FROM property p JOIN guide g ON g.property_id = p.id
         JOIN guide_version v ON v.id = g.published_version_id,
              jsonb_array_elements(v.snapshot->'sections') sec,
              jsonb_array_elements(sec->'items') it
        WHERE p.workspace_id = $1 AND p.name = 'Casa Prueba Completa'
        GROUP BY sec->>'kind'
       HAVING bool_or(it->>'kind' = 'step') AND bool_or(it->>'kind' = 'video')
          AND bool_or(it->>'kind' = 'document')`,
      [result.workspaceId],
    );
    expect(rows).toEqual([
      { kind: "arrival", kinds: expect.arrayContaining(["document", "step", "video"]) },
    ]);
  });

  it("never writes a house's Wi-Fi network or password in its Wi-Fi block's text", async () => {
    // The block shows both as copy rows from the house data; its text must not repeat them.
    const { rows } = await db.query<{
      name: string;
      network: string;
      password: string;
      text: string;
    }>(
      `SELECT p.name, p.wifi_network AS network, w.public_value AS password,
              coalesce(string_agg(t.doc::text, ' '), '') AS text
         FROM property p
         JOIN restricted_value w ON w.id = p.wifi_password_field_id
         JOIN guide g ON g.property_id = p.id
         JOIN guide_section s ON s.guide_id = g.id AND s.kind = 'wifi'
         LEFT JOIN guide_item i ON i.section_id = s.id
         LEFT JOIN guide_item_text t ON t.item_id = i.id
        WHERE p.workspace_id = ANY($1::uuid[])
        GROUP BY p.name, p.wifi_network, w.public_value ORDER BY p.name`,
      [[result.workspaceId, result.example.workspaceId]],
    );
    expect(rows.map((row) => row.name).sort()).toEqual(
      ["Casa Brisa", "Casa de ejemplo", "Casa Prueba Completa", "Loft Escazú"].sort(),
    );
    for (const row of rows) {
      expect(row.text, row.name).not.toBe("");
      expect(row.text, row.name).not.toContain(row.network);
      expect(row.text, row.name).not.toContain(row.password);
    }
    const published = await db.query<{ name: string; text: string }>(
      `SELECT p.name, string_agg(sec::text, ' ') AS text
         FROM property p JOIN guide g ON g.property_id = p.id
         JOIN guide_version v ON v.id = g.published_version_id,
              jsonb_array_elements(v.snapshot->'sections') sec
        WHERE p.workspace_id = ANY($1::uuid[]) AND sec->>'kind' = 'wifi'
        GROUP BY p.name`,
      [[result.workspaceId, result.example.workspaceId]],
    );
    expect(published.rows).toHaveLength(4);
    for (const row of published.rows) {
      const house = rows.find((entry) => entry.name === row.name)!;
      expect(row.text, row.name).not.toContain(house.network);
      expect(row.text, row.name).not.toContain(house.password);
    }
  });

  it("has past, current and upcoming stays from every channel, with stay links", async () => {
    const { rows } = await db.query<{ past: number; current: number; upcoming: number }>(
      `SELECT count(*) FILTER (WHERE checkout_date < current_date)::int AS past,
              count(*) FILTER (WHERE check_in_date <= current_date AND checkout_date > current_date)::int AS current,
              count(*) FILTER (WHERE check_in_date > current_date)::int AS upcoming
         FROM stay WHERE workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows[0]!.past).toBeGreaterThanOrEqual(6);
    expect(rows[0]!.current).toBe(3);
    // One in each house, and Casa Prueba Completa's three later ones (spec 037).
    expect(rows[0]!.upcoming).toBe(6);
    expect(
      await count(`SELECT count(*)::int AS n FROM stay WHERE workspace_id = $1`, [
        result.workspaceId,
      ]),
    ).toBe(result.counts.stays);
    const channels = await db.query<{ channel: string }>(
      `SELECT DISTINCT channel FROM stay WHERE workspace_id = $1 ORDER BY channel`,
      [result.workspaceId],
    );
    expect(channels.rows.map((row) => row.channel)).toEqual([
      "Airbnb",
      "Booking.com",
      "Directo",
      "Vrbo",
    ]);
    // Current and upcoming in each house, and Casa Prueba Completa's last ended stay (spec 031b US4).
    expect(
      await count(
        `SELECT count(*)::int AS n FROM stay_link WHERE workspace_id = $1 AND status = 'active'`,
        [result.workspaceId],
      ),
    ).toBe(7);
  });

  it("puts the houses in the seed zone and gives every stay a PRU code", async () => {
    const { rows } = await db.query<{ latitude: number | null; slug: string | null }>(
      `SELECT p.latitude, z.slug FROM property p LEFT JOIN zone z ON z.id = p.zone_id
        WHERE p.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.latitude !== null && row.slug === "prueba")).toBe(true);
    const codes = await db.query<{ code: string }>(
      `SELECT c.code FROM benefit_code c WHERE c.workspace_id = $1 AND c.revoked_at IS NULL`,
      [result.workspaceId],
    );
    expect(codes.rows).toHaveLength(result.counts.stays);
    expect(codes.rows.every((row) => /^PRU-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(row.code))).toBe(true);
  });

  it("makes the network as staff, with bookings off, and gives the business email one business (FR-016, FR-019)", async () => {
    const { rows } = await db.query<{
      name: string;
      zone: string;
      offers: number;
      booking_enabled: boolean;
      created_by: string;
      offer_by: string;
    }>(
      `SELECT b.name, z.slug AS zone, b.booking_enabled, b.created_by,
              (SELECT count(*)::int FROM business_offer o WHERE o.business_id = b.id) AS offers,
              (SELECT o.created_by FROM business_offer o WHERE o.business_id = b.id) AS offer_by
         FROM business b JOIN zone z ON z.id = b.zone_id ORDER BY b.name`,
    );
    expect(rows.map((row) => row.name)).toEqual(NETWORK_NAMES);
    for (const row of rows) {
      expect(row).toMatchObject({
        zone: "prueba",
        offers: 1,
        booking_enabled: false,
        created_by: staff.userId,
        offer_by: staff.userId,
      });
    }
    const accesses = await db.query<{ name: string; email: string; role: string; status: string }>(
      `SELECT b.name, a.email, a.role, a.status FROM business_access a
         JOIN business b ON b.id = a.business_id ORDER BY b.name`,
    );
    expect(accesses.rows).toEqual(
      NETWORK_NAMES.map((name) =>
        name === SEED_OWNED_BUSINESS
          ? { name, email: seller.email, role: "owner", status: "active" }
          : { name, email: FORMER_CASHIER_EMAIL, role: "cashier", status: "removed" },
      ),
    );
    expect(result.counts.businesses).toBe(NETWORK_NAMES.length);
  });

  it("lets a guest with the current stay link see the door code (copied from the portal)", async () => {
    const brisa = await house("Casa Brisa");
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
      host,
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
      [SEED_HOLDING.en, SEED_HOLDING.es].sort(),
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
    const response = await wsApi(ctx, host, "GET", result.workspaceId, "/analytics?period=30");
    expect(response.statusCode, response.body).toBe(200);
    const s = response.json() as AnalyticsSummary;
    for (const [key, value] of Object.entries(s.guideValue)) {
      expect(value, key).toBeGreaterThan(0);
    }
    expect(s.opensByDay).toHaveLength(30);
    expect(s.opensByDay.some((day) => day.opens > 0)).toBe(true);
    expect(s.topics.length).toBeGreaterThanOrEqual(5);
    const statuses = s.requests.byStatus.map((entry) => entry.status);
    expect(statuses).toContain("confirmed");
    expect(statuses).not.toContain("waiting");
    // AI replies stay under the plans' pool: 50 with a Free house, 100 Pro and 200 Business.
    const usage = await db.query<{ replies: number }>(
      `SELECT coalesce(sum(replies), 0)::int AS replies FROM chat_usage_daily
        WHERE workspace_id = $1 AND day > current_date - 30`,
      [result.workspaceId],
    );
    expect(usage.rows[0]!.replies).toBeLessThan(350);
  });

  it("has extras with requests in every state, and writes no demo history (FR-005)", async () => {
    expect(
      await count(`SELECT count(*)::int AS n FROM extra WHERE workspace_id = $1`, [
        result.workspaceId,
      ]),
    ).toBe(10);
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
    expect(
      await count(
        `SELECT count(*)::int AS n FROM security_event WHERE type = 'workspace.demo_seeded'`,
      ),
    ).toBe(0);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM admin_action WHERE action = 'account.demo_created'`,
      ),
    ).toBe(0);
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

  it("returns names, plans, scores and guide links, never a code or a stay link, and sends no email", () => {
    const text = withoutGeneratedIds(JSON.stringify(result));
    expect(result.properties).toContainEqual({
      name: "Casa Brisa",
      guideUrl: expect.stringContaining("http://127.0.0.1:3001/g/"),
      plan: "pro",
      score: expect.any(Number),
    });
    expect(text).not.toContain("/s/");
    expect(text).not.toContain("4821");
    expect(text).not.toContain("2580");
    expect(text).not.toContain("0000");
    expect(text).not.toContain("guia-de-ejemplo");
    expect(text).not.toContain("PRU-");
    expect(result.example).toEqual({
      workspaceId: expect.any(String),
      workspaceName: "Guía de ejemplo",
      property: {
        name: "Casa de ejemplo",
        guideUrl: expect.stringContaining("http://127.0.0.1:3001/g/"),
        plan: "business",
        score: expect.any(Number),
      },
    });
    expect(emailsAfter).toBe(emailsBefore);
  });

  it("makes no one but the host a member of the seeded workspaces", async () => {
    const { rows } = await db.query<{ workspace_id: string; user_id: string; role: string }>(
      `SELECT workspace_id, user_id, role FROM membership WHERE workspace_id = ANY($1)
          OR user_id = $2 ORDER BY workspace_id`,
      [[result.workspaceId, result.example.workspaceId], host.userId],
    );
    expect(rows).toEqual(
      [result.workspaceId, result.example.workspaceId]
        .sort()
        .map((id) => ({ workspace_id: id, user_id: host.userId, role: "owner" })),
    );
  });
});

/**
 * Spec 039 (design D5 and the auditor's review): the public example lives in a workspace of its
 * own, the host's alone, with one Business house in the seed zone and one stay marked
 * `public_example`, whose link is made like any stay's and never printed.
 */
describe("the public example (spec 039, design D5)", () => {
  const exampleHouse = async () =>
    (
      await db.query<{
        id: string;
        name: string;
        plan: string;
        zone: string | null;
        lockbox: string;
        wifi: string;
        public_id: string;
      }>(
        `SELECT p.id, p.name, p.plan, z.slug AS zone, p.lockbox_code_field_id AS lockbox,
                (SELECT public_value FROM restricted_value WHERE id = p.wifi_password_field_id) AS wifi,
                (SELECT public_id FROM guide_link WHERE property_id = p.id AND status = 'active') AS public_id
           FROM property p LEFT JOIN zone z ON z.id = p.zone_id WHERE p.workspace_id = $1`,
        [result.example.workspaceId],
      )
    ).rows;

  it("is one Business house in the seed zone, made Free and moved by staff", async () => {
    const houses = await exampleHouse();
    expect(houses).toHaveLength(1);
    expect(houses[0]).toMatchObject({
      name: "Casa de ejemplo",
      plan: "business",
      zone: "prueba",
      wifi: "guia-de-ejemplo",
    });
    const { rows } = await db.query<{ plans: string[]; days: number[] }>(
      `SELECT array_agg(plan ORDER BY day) AS plans,
              array_agg(((now() AT TIME ZONE 'America/Costa_Rica')::date - day) ORDER BY day) AS days
         FROM property_plan_change WHERE workspace_id = $1 AND active_after`,
      [result.example.workspaceId],
    );
    expect(rows[0]).toEqual({ plans: ["free", "business"], days: [75, 74] });
    const changes = await db.query<{ staff_user_id: string; note: string }>(
      `SELECT staff_user_id, after->>'note' AS note FROM admin_action
        WHERE action = 'account.plan_changed' AND target_id = $1`,
      [result.example.workspaceId],
    );
    expect(changes.rows).toEqual([
      { staff_user_id: staff.userId, note: "Casa de ejemplo pasa a Business." },
    ]);
    // The auditor's condition (a): its own plan is the public's ceiling, 200 replies a month, while
    // no charge of it fails (no billing start is set on a seeded stage).
    const inputs = await workspaceLimitInputs(
      ctx.app.get<DbHandle>(DB_HANDLE).db,
      result.example.workspaceId,
    );
    expect(replyLimit(inputs!)).toMatchObject({ limit: 200 });
    expect(
      await count(`SELECT count(*)::int AS n FROM plan_charge WHERE workspace_id = $1`, [
        result.example.workspaceId,
      ]),
    ).toBe(0);
  });

  it("has the stage's one example stay, a month in and for a year more, with a link and a code", async () => {
    const { rows } = await db.query<{
      id: string;
      guest_name: string;
      source: string;
      status: string;
      since: number;
      left: number;
      links: number;
      codes: string[];
    }>(
      `SELECT s.id, s.guest_name, s.source, s.status,
              ((now() AT TIME ZONE 'America/Costa_Rica')::date - s.check_in_date) AS since,
              (s.checkout_date - (now() AT TIME ZONE 'America/Costa_Rica')::date) AS left,
              (SELECT count(*)::int FROM stay_link l WHERE l.stay_id = s.id AND l.status = 'active') AS links,
              (SELECT array_agg(c.code) FROM benefit_code c WHERE c.stay_id = s.id) AS codes
         FROM stay s WHERE s.public_example`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      guest_name: "Huésped de ejemplo",
      source: "manual",
      status: "active",
      since: 30,
      left: 365,
      links: 1,
    });
    expect(rows[0]!.codes).toHaveLength(1);
    expect(rows[0]!.codes[0]).toMatch(/^PRU-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(
      await count(`SELECT count(*)::int AS n FROM stay WHERE workspace_id = $1`, [
        result.example.workspaceId,
      ]),
    ).toBe(1);
  });

  it("shows its plainly fake code to the public and marks the house in the portal", async () => {
    const [home] = await exampleHouse();
    const [example] = (await db.query<{ id: string }>(`SELECT id FROM stay WHERE public_example`))
      .rows;
    const copy = await wsApi(
      ctx,
      host,
      "POST",
      result.example.workspaceId,
      `/properties/${home!.id}/share/stays/${example!.id}/link`,
    );
    expect(copy.statusCode, copy.body).toBe(200);
    const token = (copy.json() as { url: string }).url.split("/s/")[1]!;
    const session = await exchange(ctx, token);
    expect(session.response.statusCode, session.response.body).toBe(200);
    const reveal = await guest(ctx, "POST", "/api/v1/guest/reveals", {
      payload: { publicId: home!.public_id, fieldId: home!.lockbox },
      cookie: session.cookie!,
    });
    expect(reveal.statusCode, reveal.body).toBe(200);
    expect(reveal.json()).toEqual({ value: "0000" });
    const data = await wsApi(
      ctx,
      host,
      "GET",
      result.example.workspaceId,
      `/properties/${home!.id}/house`,
    );
    expect(data.statusCode, data.body).toBe(200);
    expect(data.json()).toMatchObject({ publicExample: true });
  });
});

const CR = "America/Costa_Rica";

/** The workspace's purchases with their invoice photos if any, by the purchase's day in Costa Rica. */
async function purchasesOf(workspaceId: string) {
  const { rows } = await db.query<{
    id: string;
    business: string;
    business_id: string;
    day: string;
    received_day: string;
    total_crc: number;
    guest_discount_bp: number;
    photo_id: string | null;
    photo_status: string | null;
    declared_type: string | null;
    upload_key: string | null;
  }>(
    `SELECT pu.id, pu.business_id, b.name AS business, pu.total_crc, pu.guest_discount_bp,
            (pu.device_time AT TIME ZONE '${CR}')::date::text AS day,
            (pu.received_at AT TIME ZONE '${CR}')::date::text AS received_day,
            ip.id AS photo_id, ip.status AS photo_status, ip.declared_type, ip.upload_key
       FROM purchase pu JOIN business b ON b.id = pu.business_id
       LEFT JOIN invoice_photo ip ON ip.id = pu.invoice_photo_id
      WHERE pu.workspace_id = $1 ORDER BY pu.received_at`,
    [workspaceId],
  );
  return rows;
}

describe("Casa Prueba Completa, the test house (spec 031b US4, spec 037)", () => {
  const completa = () => house("Casa Prueba Completa");

  /** A stay link's token, copied from the portal as the host would. */
  async function copiedToken(propertyId: string, stayId: string): Promise<string> {
    const copy = await wsApi(
      ctx,
      host,
      "POST",
      result.workspaceId,
      `/properties/${propertyId}/share/stays/${stayId}/link`,
    );
    expect(copy.statusCode, copy.body).toBe(200);
    return (copy.json() as { url: string }).url.split("/s/")[1]!;
  }

  it("has a pin, a keybox with its code sealed, Wi-Fi and a check-in note", async () => {
    const { id } = await completa();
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
      [id],
    );
    expect(rows[0]).toMatchObject({
      access_method: "keybox",
      wifi_network: "CasaPruebaCompleta",
      lockbox_kind: "lockbox_code",
      lockbox_public: null,
      wifi_public: "PRUEBA-3333",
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
      host,
      "GET",
      result.workspaceId,
      `/shared-blocks/${block.id}/properties`,
    );
    expect(used.statusCode, used.body).toBe(200);
    const houses = used.json() as SharedBlockProperties;
    expect(houses.inherit.map((entry) => entry.name).sort()).toEqual([
      "Casa Brisa",
      "Casa Prueba Completa",
    ]);
    expect(houses.exclude.map((entry) => entry.name)).toEqual(["Loft Escazú"]);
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
    const items = block.published_snapshot.items.length;
    expect(guides.rows).toEqual([
      { name: "Casa Brisa", items },
      { name: "Casa Prueba Completa", items },
      { name: "Loft Escazú", items: 0 },
    ]);
  });

  it("opens its current stay link with the keybox code, and its ended one as ended", async () => {
    const { id } = await completa();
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
      [id],
    );
    const current = rows.find((row) => !row.ended)!;
    const ended = rows.find((row) => row.ended)!;
    const lockbox = await db.query<{ id: string; public_id: string }>(
      `SELECT p.lockbox_code_field_id AS id, gl.public_id
         FROM property p JOIN guide_link gl ON gl.property_id = p.id AND gl.status = 'active'
        WHERE p.id = $1`,
      [id],
    );
    const session = await exchange(ctx, await copiedToken(id, current.stay_id));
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

  it("covers every guide topic with every kind of item, in two published versions", async () => {
    const { id } = await completa();
    const view = await wsApi(ctx, host, "GET", result.workspaceId, `/properties/${id}/guide`);
    expect(view.statusCode, view.body).toBe(200);
    expect((view.json() as GuideView).missingTopics).toEqual([]);
    const kinds = await db.query<{ number: number; kinds: string[]; items: number }>(
      `SELECT v.number, count(*)::int AS items, array_agg(DISTINCT it->>'kind') AS kinds
         FROM guide_version v JOIN guide g ON g.id = v.guide_id,
              jsonb_array_elements(v.snapshot->'sections') sec,
              jsonb_array_elements(sec->'items') it
        WHERE g.property_id = $1 GROUP BY v.number ORDER BY v.number`,
      [id],
    );
    expect(kinds.rows.map((row) => row.number)).toEqual([1, 2]);
    expect(kinds.rows[1]!.items).toBe(kinds.rows[0]!.items + 1);
    expect(kinds.rows[1]!.kinds.sort()).toEqual([
      "document",
      "fact",
      "image",
      "recommendation",
      "step",
      "text",
      "video",
    ]);
  });

  it("gives its current guest today's points and a redemption (spec 037 FR-004)", async () => {
    const { id } = await completa();
    const { rows } = await db.query<{ source: string; points: number }>(
      `SELECT e.source, e.points FROM points_entry e
         JOIN benefit_code c ON c.id = e.benefit_code_id
         JOIN stay s ON s.id = c.stay_id
        WHERE s.property_id = $1 AND s.check_in_date <= current_date
          AND s.checkout_date > current_date
        ORDER BY e.points DESC`,
      [id],
    );
    expect(rows).toEqual([
      { source: "purchase", points: 45 },
      { source: "redemption", points: -25 },
    ]);
  });

  it("has a question saved in the guide, one discarded and one waiting (spec 037)", async () => {
    const { id } = await completa();
    const { rows } = await db.query<{ outcome: string; in_guide: boolean; n: number }>(
      `SELECT coalesce(r.outcome, 'pending') AS outcome, bool_and(i.id IS NOT NULL) AS in_guide,
              count(*)::int AS n
         FROM agent_trace t JOIN conversation c ON c.id = t.conversation_id
         LEFT JOIN question_resolution r ON r.trace_id = t.id
         LEFT JOIN guide_item i ON i.id = r.item_id AND i.section_id = r.section_id
        WHERE c.property_id = $1 AND t.decision = 'held'
        GROUP BY 1 ORDER BY 1`,
      [id],
    );
    expect(rows.map((row) => row.outcome)).toEqual(["discarded", "pending", "saved"]);
    expect(rows[2]!.in_guide).toBe(true);
  });

  it("hides its unpublished extra from the guest (spec 037 FR-003)", async () => {
    const { id } = await completa();
    const { rows } = await db.query<{ name: string; visible: boolean }>(
      `SELECT name->>'es' AS name, visible FROM extra WHERE property_id = $1 ORDER BY position`,
      [id],
    );
    expect(rows.filter((row) => !row.visible).map((row) => row.name)).toEqual([
      "Masaje en la terraza",
    ]);
    expect(rows).toHaveLength(5);
  });
});

describe("the seed's house data (spec 037 FR-005, FR-006)", () => {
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
        name: "Casa Prueba Completa",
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

describe("the seed's files (spec 031b US5, spec 039 FR-013)", () => {
  it("stores each guide file as an upload sent for processing, and places it", async () => {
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
    // 3 covers, 9 block photos, 6 image items and 3 extras' photos, the video and the PDF, each
    // stored once.
    expect(media.rows).toHaveLength(23);
    const types = { image: "image/webp", video: "video/mp4", document: "application/pdf" };
    expect(
      media.rows
        .filter((row) => row.kind !== "image")
        .map((row) => row.kind)
        .sort(),
    ).toEqual(["document", "video"]);
    for (const row of media.rows) {
      expect(row).toMatchObject({
        status: "processing",
        upload_status: "received",
        declared_type: types[row.kind as keyof typeof types],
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
                WHERE p.workspace_id = $1 AND p.name = 'Casa Prueba Completa' AND i.kind = 'image'
                  AND i.media_id IS NOT NULL) AS images,
              (SELECT count(*)::int FROM extra WHERE workspace_id = $1
                AND media_id IS NOT NULL) AS extras`,
      [result.workspaceId],
    );
    expect(placed.rows[0]).toEqual({ covers: 3, blocks: 9, images: 6, extras: 7 });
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
         FROM network_image i LEFT JOIN business b ON b.id = i.business_id`,
    );
    const souvenirs = await count(`SELECT count(*)::int AS n FROM souvenir`);
    expect(souvenirs).toBe(6);
    expect(images.rows).toHaveLength(NETWORK_NAMES.length * 3 + souvenirs);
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
    expect(await count(`SELECT count(*)::int AS n FROM souvenir WHERE image_id IS NULL`)).toBe(0);
    const jobs = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND data->>'imageId' = ANY($2)`,
      [JOB_QUEUES.networkImageProcess, images.rows.map((row) => row.id)],
    );
    expect(jobs.rows[0]!.n).toBe(images.rows.length);
  });
});

describe("the seed's money, bookings and audit (spec 031b US2, spec 039 FR-015)", () => {
  it("records purchases over four months, some without a photo, the others sent for processing", async () => {
    const rows = await purchasesOf(result.workspaceId);
    expect(rows.length).toBeGreaterThanOrEqual(20);
    expect(rows.length).toBe(result.counts.purchases);
    expect(new Set(rows.map((row) => row.day.slice(0, 7))).size).toBeGreaterThanOrEqual(4);
    const without = rows.filter((row) => row.photo_id === null);
    expect(without.length).toBe(result.counts.purchasesWithoutPhoto);
    expect(without.length).toBeGreaterThanOrEqual(3);
    const storage = ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE);
    for (const row of rows) {
      // Dated by its own day everywhere: Analítica and the panel read when it arrived.
      expect(row.received_day).toBe(row.day);
      if (row.photo_id === null) continue;
      expect(row.photo_status).toBe("processing");
      expect(row.declared_type).toBe("image/jpeg");
      expect(await storage.exists(row.upload_key!)).toBe(true);
    }
    const photos = rows.flatMap((row) => row.photo_id ?? []);
    const jobs = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND data->>'photoId' = ANY($2)`,
      [JOB_QUEUES.invoicePhotoProcess, photos],
    );
    expect(jobs.rows[0]!.n).toBe(photos.length);
  });

  it("lists the purchases without a photo in staff's «Por revisar» and month lists, as «Sin foto» (T031)", async () => {
    const without = (await purchasesOf(result.workspaceId)).filter((row) => row.photo_id === null);
    expect(without.length).toBeGreaterThanOrEqual(3);
    // Every page of a list: what staff would read by scrolling.
    const read = async (path: string) => {
      const items: AuditPurchaseRow[] = [];
      for (let page = 1; ; page++) {
        const response = await adminCall(ctx, staff.cookie, "GET", `${path}&page=${page}`);
        expect(response.statusCode).toBe(200);
        const body = response.json() as AuditPage<AuditPurchaseRow>;
        items.push(...body.items);
        if (!body.hasMore) return items;
      }
    };
    const toReview = await read("/purchases?tab=invoices");
    const onlyWithout = await read("/purchases?tab=invoices&photo=none");
    for (const row of without) {
      // Still to review: never looked at, or waiting on the business's answer.
      expect(toReview.find((item) => item.id === row.id)).toMatchObject({
        hasPhoto: false,
        review: expect.stringMatching(/^(pending|clarification)$/),
      });
      expect(onlyWithout.map((item) => item.id)).toContain(row.id);
      const month = await read(`/purchases?tab=all&month=${row.day.slice(0, 7)}`);
      expect(month.find((item) => item.id === row.id)).toMatchObject({ hasPhoto: false });
    }
    expect(onlyWithout.every((item) => !item.hasPhoto)).toBe(true);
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
        host,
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
      `SELECT p.status, p.amount_crc, b.status AS batch_status
         FROM payout p JOIN payout_batch b ON b.id = p.batch_id WHERE p.workspace_id = $1`,
      [result.workspaceId],
    );
    expect(payouts.rows).toEqual([{ status: "paid", amount_crc: paidCrc, batch_status: "closed" }]);
    expect(
      await count(`SELECT count(*)::int AS n FROM payout_batch WHERE status <> 'closed'`),
    ).toBe(0);
  });

  it("counts the network on Analítica for 90 days by each purchase's day", async () => {
    const response = await wsApi(ctx, host, "GET", result.workspaceId, "/analytics?period=90");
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

  it("has statements in each state, and shows the business account its own panel only", async () => {
    const statements = await db.query<{ status: string }>(
      `SELECT DISTINCT status FROM business_statement ORDER BY status`,
    );
    expect(statements.rows.map((row) => row.status)).toEqual(["overdue", "paid", "sent"]);
    const owned = await db.query<{ id: string }>(`SELECT id FROM business WHERE name = $1`, [
      SEED_OWNED_BUSINESS,
    ]);
    const shopId = owned.rows[0]!.id;
    const months = await providerCall(
      ctx,
      seller.cookie,
      "GET",
      `/businesses/${shopId}/statement/months`,
    );
    expect(months.statusCode, months.body).toBe(200);
    expect((months.json() as ProviderStatementMonths).statements.length).toBeGreaterThan(0);

    const first = (await purchasesOf(result.workspaceId)).find(
      (row) => row.business === SEED_OWNED_BUSINESS,
    )!;
    const day = await providerCall(
      ctx,
      seller.cookie,
      "GET",
      `/businesses/${shopId}/purchases?day=${first.day}`,
    );
    expect(day.statusCode, day.body).toBe(200);
    expect(
      (day.json() as ProviderPurchases).purchases.some((row) => row.purchaseId === first.id),
    ).toBe(true);
    const bookings = await providerCall(
      ctx,
      seller.cookie,
      "GET",
      `/businesses/${shopId}/bookings?view=past`,
    );
    expect(bookings.statusCode, bookings.body).toBe(200);
    expect((bookings.json() as ProviderBookingList).items).toBeInstanceOf(Array);

    // FR-016: no other business opens for the business account.
    const other = await db.query<{ id: string }>(
      `SELECT id FROM business WHERE name <> $1 LIMIT 1`,
      [SEED_OWNED_BUSINESS],
    );
    const refused = await providerCall(
      ctx,
      seller.cookie,
      "GET",
      `/businesses/${other.rows[0]!.id}/statement/months`,
    );
    expect(refused.statusCode).toBeGreaterThanOrEqual(400);
  });

  it("has a booking in each state, each answered by the business email's access", async () => {
    // Each moved by whom the product lets move it. The moves share the seed's transaction time,
    // so they are compared as a sorted list.
    const { rows } = await db.query<{ status: string; moves: string[]; answered_by: string[] }>(
      `SELECT b.status,
              array_agg(coalesce(e.from_status, '') || '>' || e.to_status || ':' || e.actor
                        ORDER BY coalesce(e.from_status, '') || '>' || e.to_status || ':' || e.actor) AS moves,
              array_remove(array_agg(DISTINCT a.email), NULL) AS answered_by
         FROM booking b
         JOIN benefit_code c ON c.id = b.code_id
         JOIN booking_event e ON e.booking_id = b.id
         LEFT JOIN business_access a ON a.id = e.access_id
        WHERE c.workspace_id = $1
        GROUP BY b.id, b.status`,
      [result.workspaceId],
    );
    expect(Object.fromEntries(rows.map((row) => [row.status, row.moves]))).toEqual({
      came: [">pending:guest", "confirmed>came:system", "pending>confirmed:access"],
      cancelled: [">pending:guest", "pending>cancelled:guest"],
      confirmed: [">pending:guest", "pending>confirmed:access"],
      declined: [">pending:guest", "pending>declined:access"],
      no_show: [">pending:guest", "confirmed>no_show:access", "pending>confirmed:access"],
      pending: [">pending:guest"],
      proposed: [">pending:guest", "pending>proposed:access"],
      unconfirmed: [">pending:guest", "pending>unconfirmed:system"],
    });
    expect(rows).toHaveLength(result.counts.bookings);
    const answered = new Set(rows.flatMap((row) => row.answered_by));
    expect([...answered]).toEqual([seller.email]);
  });

  it("has missing-purchase reports, clock warnings and staff's reviews", async () => {
    const reports = await db.query<{ status: string; reviewed_by: string | null }>(
      `SELECT status, reviewed_by FROM missing_purchase_report WHERE workspace_id = $1
        ORDER BY status`,
      [result.workspaceId],
    );
    expect(reports.rows).toEqual([
      { status: "pending", reviewed_by: null },
      { status: "reviewed", reviewed_by: staff.userId },
    ]);
    const warnings = await db.query<{ status: string; reviewed_by: string | null }>(
      `SELECT w.status, w.reviewed_by FROM audit_warning w
         JOIN purchase p ON p.id = w.purchase_id
        WHERE p.workspace_id = $1 AND w.rule = 'device_time_odd' ORDER BY w.status`,
      [result.workspaceId],
    );
    expect(warnings.rows).toEqual([
      { status: "open", reviewed_by: null },
      { status: "reviewed", reviewed_by: staff.userId },
    ]);
    const reviews = await db.query<{ status: string; photo: boolean; reviewed_by: string }>(
      `SELECT r.status, p.invoice_photo_id IS NOT NULL AS photo, r.reviewed_by
         FROM purchase_review r JOIN purchase p ON p.id = r.purchase_id
        WHERE p.workspace_id = $1 ORDER BY r.status DESC`,
      [result.workspaceId],
    );
    expect(reviews.rows).toEqual([
      ...Array.from({ length: 4 }, () => ({
        status: "correct",
        photo: true,
        reviewed_by: staff.userId,
      })),
      { status: "clarification", photo: false, reviewed_by: staff.userId },
    ]);
  });
});

describe("seed refusals (FR-010 to FR-012, AC-SEC-001)", () => {
  it("refuses the production stage, and a deployed stage without STAGE", () => {
    expect(() => assertSeedAllowed({ NODE_ENV: "production", STAGE: "production" })).toThrow(
      SeedError,
    );
    expect(() => assertSeedAllowed({ NODE_ENV: "production" })).toThrow(SeedError);
    expect(() => assertSeedAllowed({ NODE_ENV: "production", STAGE: "staging" })).not.toThrow();
    expect(() => assertSeedAllowed({ NODE_ENV: "test" })).not.toThrow();
  });

  it("names which account is unverified, deleted or the master's, and writes nothing", async () => {
    const free = await account("seed-free");
    const shop = await account("seed-free-shop");
    const unverified = uniqueEmail("seed-unverified");
    await db.query(
      `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Sin verificar', $2, false)`,
      [`seed-unverified-${randomUUID()}`, unverified],
    );
    const leaving = await account("seed-leaving");
    await db.query(`UPDATE "user" SET deleted_at = now() WHERE id = $1`, [leaving.userId]);
    const before = await footprint();
    const cases: [SeedInput, string, string][] = [
      // A new host email would be created, then the whole run rolls back on the business.
      [
        inputFor({ host: uniqueEmail("nobody"), business: unverified }),
        "unverified_account",
        "business",
      ],
      [inputFor({ host: leaving.email, business: shop.email }), "deleted_account", "host"],
      [inputFor({ host: staff.email, business: shop.email }), "same_account", "master"],
      [
        inputFor({ host: free.email, business: free.email.toUpperCase() }),
        "same_account",
        "two accounts",
      ],
    ];
    for (const [input, code, words] of cases) {
      const error = await seedStage(deps, input).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(SeedError);
      expect(error).toMatchObject({ code });
      expect((error as SeedError).message).toContain(words);
      // A refusal names the role, never the address.
      expect((error as SeedError).message).not.toContain("@");
    }
    expect(await footprint()).toEqual(before);
  });

  it("refuses a stage with no master administrator", async () => {
    const before = await footprint();
    await db.query(`UPDATE "user" SET is_master = false WHERE id = $1`, [staff.userId]);
    try {
      await expect(
        seedStage(deps, inputFor({ host: uniqueEmail("no-master"), business: uniqueEmail("x") })),
      ).rejects.toMatchObject({ code: "no_master" });
    } finally {
      await db.query(`UPDATE "user" SET is_master = true WHERE id = $1`, [staff.userId]);
    }
    expect(await footprint()).toEqual(before);
  });

  it("refuses a host in a workspace, a business email with access, and a seeded stage", async () => {
    const before = await footprint();
    const busy = await newOwner(ctx, "seed-busy");
    const free = await account("seed-free-host");
    const shop = await account("seed-free-shop-2");
    await expect(
      seedStage(deps, inputFor({ host: busy.email, business: shop.email })),
    ).rejects.toMatchObject({ code: "host_busy" });
    await expect(
      seedStage(deps, inputFor({ host: free.email, business: seller.email })),
    ).rejects.toMatchObject({ code: "business_busy" });
    await expect(
      seedStage(deps, inputFor({ host: free.email, business: shop.email })),
    ).rejects.toMatchObject({ code: "already_seeded" });
    // Only the three accounts made here and the busy owner's own sign-up workspace are new.
    expect(await footprint()).toEqual({
      ...before,
      users: before.users + 3,
      workspaces: before.workspaces + 1,
    });
  });
});
