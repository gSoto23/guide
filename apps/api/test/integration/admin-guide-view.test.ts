import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuidePreview, StaffGuideView } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { insertBusiness } from "./benefits-helpers.js";
import {
  addItem,
  copyStayLink,
  guideApi,
  LOCKBOX,
  publishedGuide,
  WIFI_PASSWORD,
  type PublishedGuide,
} from "./guest-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Spec 047 part A (the auditor's checklist T1 to T5): staff read a house's published guide from
 * Admin. The answer is the stay view built from the published version, with the preview's sample
 * Benefits code and placeholder link id; it never carries a code, the Wi-Fi password (shared or
 * not), the check-in note, a guest's name, a booking code, a stay link or a chat line; it counts
 * nothing and writes one `guide.viewed` record per read. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: Awaited<ReturnType<typeof staffAccount>>;
let team: TeamWorkspace;
let house: PublishedGuide;
const tag = `gv${Date.now().toString(36)}`;
const stamp = Date.now() % 100_000;
const GATE = String(730_000 + stamp);
const NOTE = `Toca el timbre azul ${tag}`;
const GUEST = `Huésped Planta ${tag}`;
const BOOKING = `HMVIEW${stamp}`;
const CHAT = `Pregunta planta del huésped ${tag}`;
const DRAFT = `Texto sin publicar ${tag}`;
/** The planted stay's link token, set once the owner copies the link. */
let token = "";

const path = (workspaceId: string, propertyId: string, query = "") =>
  `/accounts/${workspaceId}/properties/${propertyId}/guide${query}`;

/** Counts of everything a guest visit or a support entry would add, and the view's records. */
async function counters() {
  const { rows } = await db.query<Record<string, string>>(
    `SELECT (SELECT count(*) FROM guide_open_daily WHERE property_id = $2) AS opens,
            (SELECT count(*) FROM guide_session WHERE property_id = $2) AS sessions,
            (SELECT count(*) FROM support_access WHERE workspace_id = $1) AS supports,
            (SELECT count(*) FROM security_event WHERE workspace_id = $1) AS security,
            (SELECT count(*) FROM admin_action WHERE action = 'guide.viewed' AND target_id = $2::text)
              AS records`,
    [team.workspaceId, house.propertyId],
  );
  const row = rows[0]!;
  return {
    opens: Number(row.opens),
    sessions: Number(row.sessions),
    supports: Number(row.supports),
    security: Number(row.security),
    records: Number(row.records),
  };
}

/** The owner saves the house's data page: the gate, its code and the check-in note. */
async function ownerSavesHouse() {
  const data = (
    await wsApi(ctx, team.owner, "GET", team.workspaceId, `/properties/${house.propertyId}/house`)
  ).json<{ version: string; address: Record<string, unknown>; pin: unknown }>();
  const saved = await wsApi(
    ctx,
    team.owner,
    "PUT",
    team.workspaceId,
    `/properties/${house.propertyId}/house`,
    {
      version: data.version,
      checkInTime: "15:00",
      checkoutTime: "11:00",
      accessMethod: "gate",
      gateCode: GATE,
      wifi: { network: "CasaColibri" },
      checkInNote: NOTE,
      address: {
        country: data.address.country,
        districtCode: data.address.districtCode,
        line1: data.address.line1,
        unit: data.address.unit,
        city: data.address.city,
        region: data.address.region,
        postalCode: data.address.postalCode,
      },
      pin: data.pin,
      healthCenter: null,
    },
  );
  expect(saved.statusCode, saved.body).toBe(200);
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
  team = await seedTeam(ctx, db, tag);
  house = await publishedGuide(ctx, team, { name: `Casa Vista ${tag}` });
  await ownerSavesHouse();
  const { rows: stays } = await db.query<{ id: string }>(
    `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel,
       guest_name, booking_reference, status)
     VALUES ($1, $2, 'manual', current_date, current_date + 3, 'Direct', $3, $4, 'active')
     RETURNING id`,
    [team.workspaceId, house.propertyId, GUEST, BOOKING],
  );
  const { rows: talks } = await db.query<{ id: string }>(
    `INSERT INTO conversation (workspace_id, property_id, stay_id, cookie_hash, language)
     VALUES ($1, $2, $3, $4, 'es') RETURNING id`,
    [team.workspaceId, house.propertyId, stays[0]!.id, "b".repeat(64)],
  );
  await db.query(
    `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body)
     VALUES ($1, $2, 1, 'guest', $3)`,
    [team.workspaceId, talks[0]!.id, CHAT],
  );
  token = (await copyStayLink(ctx, team, house.propertyId, stays[0]!.id)).token;
  expect(token.length).toBeGreaterThan(20);
  // A change after publishing stays in the draft.
  await addItem(ctx, team, house.propertyId, "house_rules", {
    kind: "text",
    language: "es",
    doc: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: DRAFT }] }],
    },
  });
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("the staff guide view (spec 047 part A)", () => {
  /** T1: a raw search of the answer, in each guide language. */
  async function expectNoPlant(planted: string[]) {
    for (const lang of ["es", "en"] as const) {
      const response = await adminCall(
        ctx,
        staff.cookie,
        "GET",
        path(team.workspaceId, house.propertyId, `?lang=${lang}`),
      );
      expect(response.statusCode, response.body).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      for (const value of planted) {
        expect(response.body.includes(value), `the ${lang} answer carried a planted value`).toBe(
          false,
        );
      }
      const view = response.json<StaffGuideView>();
      expect(view).toMatchObject({ source: "published", view: "stay", language: lang });
      expect(view.guide.wifi.password).toBeNull();
      expect(view.guide.checkIn.note).toBeNull();
      expect(view.guide.publicId).toBe("preview");
      expect(view.guide.share).toBeNull();
      // The full stay view: the codes are there as references, set but never shown.
      const kinds = view.guide.lockedFields.filter((field) => field.set).map((field) => field.kind);
      expect(kinds).toEqual(expect.arrayContaining(["gate_code", "lockbox_code"]));
    }
  }

  const planted = () => [
    GATE,
    LOCKBOX,
    WIFI_PASSWORD,
    NOTE,
    GUEST,
    BOOKING,
    CHAT,
    token,
    house.publicId,
    DRAFT,
  ];

  it("never carries a code, the Wi-Fi password, the note, a guest, a stay link or a chat (T1)", async () => {
    await expectNoPlant(planted());
    const view = (
      await adminCall(ctx, staff.cookie, "GET", path(team.workspaceId, house.propertyId))
    ).json<StaffGuideView>();
    expect(view).toMatchObject({
      accountName: expect.any(String),
      propertyName: `Casa Vista ${tag}`,
      languages: ["es", "en"],
      guidePublished: true,
    });
    expect(Date.parse(view.publishedAt)).not.toBeNaN();
    // The owner still reads them, so the plants are real.
    const owner = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${house.propertyId}/house`,
    );
    expect(owner.body).toContain(NOTE);
  });

  it("nor once the host shares the Wi-Fi password, stored in clear (T1)", async () => {
    const shared = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PUT",
      `/guide/locked-fields/${house.wifiId}/visibility`,
      { public: true },
    );
    expect(shared.statusCode, shared.body).toBe(200);
    const preview = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${house.propertyId}/guide/preview?view=stay&source=published`,
    );
    expect(preview.json<GuidePreview>().guide.wifi.password).toBe(WIFI_PASSWORD);
    await expectNoPlant(planted());
  });

  it("answers 404 to everyone but staff, and asks staff for a recent passkey (T2)", async () => {
    const url = `/api/v1/admin${path(team.workspaceId, house.propertyId)}`;
    const call = (cookie?: string) =>
      ctx.fastify.inject({
        method: "GET",
        url,
        headers: { origin: PORTAL_URL, ...(cookie ? { cookie } : {}) },
      });
    expect((await call(team.owner.cookie)).statusCode).toBe(404);
    const partnerEmail = uniqueEmail("guide-view-partner");
    const business = await insertBusiness(db, {
      name: `Soda Vista ${tag}`,
      country: "PE",
      latitude: -16.409,
      longitude: -71.5375,
    });
    await db.query(
      `INSERT INTO business_access (business_id, email, role, status, activated_at)
       VALUES ($1, $2, 'owner', 'active', now())`,
      [business, partnerEmail],
    );
    expect((await call(await signIn(ctx, partnerEmail))).statusCode).toBe(404);
    expect([401, 404]).toContain((await call()).statusCode);
    const stale = await staffAccount(ctx, db, { passkey: true, age: "13 hours" });
    const refused = await call(stale.cookie);
    expect(refused.statusCode).toBe(403);
    expect(refused.json<{ code: string }>().code).toBe("step_up_required");
  });

  it("counts nothing and writes one record per read (T3)", async () => {
    const before = await counters();
    for (const lang of ["en", "es"]) {
      const response = await adminCall(
        ctx,
        staff.cookie,
        "GET",
        path(team.workspaceId, house.propertyId, `?lang=${lang}`),
      );
      expect(response.statusCode).toBe(200);
    }
    const after = await counters();
    expect(after).toEqual({ ...before, records: before.records + 2 });
    const { rows } = await db.query<{
      staff_user_id: string;
      target_kind: string;
      after: { workspaceId: string; language: string; version: number };
    }>(
      `SELECT staff_user_id, target_kind, after FROM admin_action
        WHERE action = 'guide.viewed' AND target_id = $1 ORDER BY created_at DESC LIMIT 2`,
      [house.propertyId],
    );
    expect(rows.map((row) => row.after.language)).toEqual(["es", "en"]);
    for (const row of rows) {
      expect(row).toMatchObject({
        staff_user_id: staff.userId,
        target_kind: "property",
        after: { workspaceId: team.workspaceId, version: expect.any(Number) },
      });
    }
  });

  it("serves the published version only: no draft, no other version, no unpublished guide (T4)", async () => {
    for (const query of ["?source=draft", "?source=1", "?view=property", "?version=1"]) {
      const response = await adminCall(
        ctx,
        staff.cookie,
        "GET",
        path(team.workspaceId, house.propertyId, query),
      );
      expect(response.statusCode, query).toBe(422);
    }
    const draft = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${house.propertyId}/guide/preview?view=stay&source=draft`,
    );
    expect(draft.body).toContain(DRAFT);
    const unpublished = await publishedGuide(ctx, team, {
      name: `Casa Borrador ${tag}`,
      skipShare: true,
    });
    await db.query(
      `UPDATE guide SET status = 'draft', published_version_id = NULL WHERE property_id = $1`,
      [unpublished.propertyId],
    );
    const before = await counters();
    const response = await adminCall(
      ctx,
      staff.cookie,
      "GET",
      path(team.workspaceId, unpublished.propertyId),
    );
    expect(response.statusCode).toBe(404);
    expect(await counters()).toEqual(before);
  });

  it("answers 404 for another account's house and a removed house (T5)", async () => {
    const other = await seedTeam(ctx, db, `${tag}-otra`);
    const before = await counters();
    const foreign = await adminCall(
      ctx,
      staff.cookie,
      "GET",
      path(other.workspaceId, house.propertyId),
    );
    expect(foreign.statusCode).toBe(404);
    // The house removed (the account holds two Free houses, so it is this one, put back after).
    await db.query(
      `UPDATE property SET status = 'removed', removed_at = now(),
         purge_after = now() + interval '30 days' WHERE id = $1`,
      [house.propertyId],
    );
    try {
      const gone = await adminCall(
        ctx,
        staff.cookie,
        "GET",
        path(team.workspaceId, house.propertyId),
      );
      expect(gone.statusCode).toBe(404);
    } finally {
      await db.query(
        `UPDATE property SET status = 'active', removed_at = NULL, purge_after = NULL WHERE id = $1`,
        [house.propertyId],
      );
    }
    expect(await counters()).toEqual(before);
  });

  it("opens in the asked language when the guide has it, else in its main one", async () => {
    const english = (
      await adminCall(
        ctx,
        staff.cookie,
        "GET",
        path(team.workspaceId, house.propertyId, "?lang=en"),
      )
    ).json<StaffGuideView>();
    expect(english.language).toBe("en");
    const main = (
      await adminCall(ctx, staff.cookie, "GET", path(team.workspaceId, house.propertyId))
    ).json<StaffGuideView>();
    expect(main.language).toBe("es");
  });
});
