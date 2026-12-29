import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AccountDetail, AccountHouseSheet } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { insertFeed, insertProperty, insertStay, seedTeam } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 046 parts A and B: an account's team (members by role, then pending invitations) and its
 * houses with photo, zone and guide badge; one house's read-only sheet with counts and channel
 * names only. Fictional accounts and example.com addresses only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";
let team: Awaited<ReturnType<typeof seedTeam>>;
let houseId = "";
let draftHouseId = "";
const tag = `ah${Date.now().toString(36)}`;
const GUEST = `Huésped ${tag}`;

function isoDay(offset: number): string {
  const day = new Date(Date.now() + offset * 86_400_000);
  return day.toISOString().slice(0, 10);
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
  team = await seedTeam(ctx, db, tag);
  await db.query(
    `INSERT INTO invitation (workspace_id, email, role, token_hash, expires_at)
     VALUES ($1, $2, 'agent', $3, now() + interval '7 days'),
            ($1, $4, 'admin', $5, now() - interval '1 day')`,
    [
      team.workspaceId,
      `${tag}-pendiente@example.com`,
      `hash-a-${tag}`,
      `${tag}-vencida@example.com`,
      `hash-b-${tag}`,
    ],
  );
  houseId = await insertProperty(db, team.workspaceId, { name: `Casa Brisa ${tag}` });
  draftHouseId = await insertProperty(db, team.workspaceId, { name: `Loft ${tag}` });
  const { rows: guides } = await db.query<{ id: string }>(
    `INSERT INTO guide (workspace_id, property_id, status, completeness, published_at)
     VALUES ($1, $2, 'published', 100, '2026-12-21T15:00:00Z') RETURNING id`,
    [team.workspaceId, houseId],
  );
  const guideId = guides[0]!.id;
  const { rows: versions } = await db.query<{ id: string }>(
    `INSERT INTO guide_version (workspace_id, guide_id, number, cause, snapshot, snapshot_schema, languages)
     VALUES ($1, $2, 1, 'publish', '{"schema":1,"languages":["es","en"],"sections":[]}', 1, ARRAY['es','en'])
     RETURNING id`,
    [team.workspaceId, guideId],
  );
  await db.query(`UPDATE guide SET published_version_id = $1 WHERE id = $2`, [
    versions[0]!.id,
    guideId,
  ]);
  await db.query(
    `INSERT INTO guide (workspace_id, property_id, status, completeness) VALUES ($1, $2, 'draft', 40)`,
    [team.workspaceId, draftHouseId],
  );
  await db.query(
    `INSERT INTO guide_link (workspace_id, property_id, public_id, created_by)
     VALUES ($1, $2, $3, $4)`,
    [team.workspaceId, houseId, "abcdefghijklmnopqrstuvwxyz", team.owner.userId],
  );
  await insertFeed(db, team.workspaceId, houseId, { channel: "airbnb" });
  await insertFeed(db, team.workspaceId, houseId, { channel: "other", channelLabel: "Hostaway" });
  await insertStay(db, team.workspaceId, houseId, {
    checkInDate: isoDay(3),
    checkoutDate: isoDay(6),
    guestName: GUEST,
  });
  await insertStay(db, team.workspaceId, houseId, {
    checkInDate: isoDay(10),
    checkoutDate: isoDay(12),
    guestName: GUEST,
  });
  // Not counted: a past stay, a block and a cancelled stay.
  await insertStay(db, team.workspaceId, houseId, {
    checkInDate: isoDay(-9),
    checkoutDate: isoDay(-7),
  });
  await insertStay(db, team.workspaceId, houseId, {
    checkInDate: isoDay(20),
    checkoutDate: isoDay(22),
    mayBeBlock: true,
  });
  await insertStay(db, team.workspaceId, houseId, {
    checkInDate: isoDay(30),
    checkoutDate: isoDay(32),
    status: "cancelled",
  });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("Admin «Cuentas»: the team and the houses (spec 046 parts A and B)", () => {
  it("lists the members by role, then the pending invitations, by email only", async () => {
    const response = await adminCall(ctx, staff, "GET", `/accounts/${team.workspaceId}`);
    expect(response.statusCode, response.body).toBe(200);
    const account = response.json<AccountDetail>();
    expect(account.team).toEqual([
      { email: team.owner.email, role: "owner", pending: false },
      { email: team.admin.email, role: "admin", pending: false },
      { email: team.agent.email, role: "agent", pending: false },
      { email: `${tag}-pendiente@example.com`, role: "agent", pending: true },
    ]);
    for (const member of account.team) {
      expect(Object.keys(member).sort()).toEqual(["email", "pending", "role"]);
    }
  });

  it("gives each house its zone and guide badge, and no photo when none is set", async () => {
    const account = (
      await adminCall(ctx, staff, "GET", `/accounts/${team.workspaceId}`)
    ).json<AccountDetail>();
    const published = account.houses.find((house) => house.id === houseId)!;
    const draft = account.houses.find((house) => house.id === draftHouseId)!;
    expect(published).toMatchObject({
      zone: "Sámara",
      photoUrl: null,
      guide: "published",
    });
    expect(draft.guide).toBe("unpublished");
    expect(Object.keys(published).sort()).toEqual(
      ["guide", "id", "name", "photoUrl", "plan", "status", "zone"].sort(),
    );
  });

  it("reads one house's sheet with counts and channel names, never guest data", async () => {
    const response = await adminCall(
      ctx,
      staff,
      "GET",
      `/accounts/${team.workspaceId}/properties/${houseId}`,
    );
    expect(response.statusCode, response.body).toBe(200);
    const sheet = response.json<AccountHouseSheet>();
    expect(sheet).toMatchObject({
      id: houseId,
      zone: "Sámara",
      country: "CR",
      plan: "free",
      languages: ["es", "en"],
      lastPublishedAt: "2026-12-21T15:00:00.000Z",
      missingFacts: 0,
      calendars: [
        { channel: "airbnb", label: null },
        { channel: "other", label: "Hostaway" },
      ],
      upcomingStays: 2,
    });
    // Spec 047 FR-A01: the sheet no longer carries the house link; «Ver la guía» opens Admin's view.
    expect(Object.keys(sheet).sort()).toEqual(
      [
        "calendars",
        "country",
        "guide",
        "id",
        "languages",
        "lastPublishedAt",
        "missingFacts",
        "name",
        "photoUrl",
        "plan",
        "upcomingStays",
        "zone",
      ].sort(),
    );
    expect(response.body).not.toContain(GUEST);
    expect(response.body).not.toContain("a1b2.ics");
    expect(response.body).not.toContain("abcdefghijklmnopqrstuvwxyz");
  });

  it("gives a draft guide no languages, and another account's house 404", async () => {
    const draft = (
      await adminCall(ctx, staff, "GET", `/accounts/${team.workspaceId}/properties/${draftHouseId}`)
    ).json<AccountHouseSheet>();
    expect(draft.guide).toBe("unpublished");
    expect(draft.languages).toEqual([]);
    const other = await seedTeam(ctx, db, `${tag}-otra`);
    const foreign = await adminCall(
      ctx,
      staff,
      "GET",
      `/accounts/${other.workspaceId}/properties/${houseId}`,
    );
    expect(foreign.statusCode).toBe(404);
  });

  it("answers a host 404 on the admin routes", async () => {
    const response = await ctx.app.inject({
      method: "GET",
      url: `/api/v1/admin/accounts/${team.workspaceId}/properties/${houseId}`,
      headers: { cookie: team.owner.cookie },
    });
    expect(response.statusCode).toBe(404);
  });
});
