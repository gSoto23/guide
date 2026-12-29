import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  CalendarFeedList,
  CreatedCalendarFeed,
  GuidePreview,
  GuideVersionList,
  HouseData,
  HouseDataSaved,
  PropertyDetail,
  SecurityEventPage,
} from "@guidesk/contracts";
import { startIcalServer, type IcalServer } from "@guidesk/testing/ical-server";
import { systemQuery } from "./helpers.js";
import {
  captureLogs,
  READY_FACTS,
  seedTeam,
  wsApi,
  type Member,
  type TeamWorkspace,
} from "./property-helpers.js";
import { enter, openAccessId, supportChanges, supportStaff } from "./support-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 046 part C on one house (FR-C15, FR-C16, FR-C18, FR-C21, FR-C22): support sees whether a
 * code, the Wi-Fi password or the check-in note is set, never the value; it replaces them without
 * any value reaching an answer, the admin log, the security log or the app's logs; it never makes a
 * password public (B1) and the note's warning tells it nothing about stored codes (B3); a
 * calendar it adds brings its stays in through the refresh job (B4). Fictional data only; the
 * values are built at runtime.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let ical: IcalServer;
const certificateDir = mkdtempSync(join(tmpdir(), "guidesk-ical-certs-"));
let team: TeamWorkspace;
let staff: Member;
let accessId = "";
let houseId = "";
const tag = `sh${Date.now().toString(36)}`;
const stamp = Date.now() % 100_000;
const GATE = String(610_000 + stamp);
const NEW_GATE = String(720_000 + stamp);
const WIFI = ["Selva", "Verde", String(stamp)].join("");
const NEW_WIFI = ["Rio", "Celeste", String(stamp)].join("");
const NOTE = `El portón abre con ${GATE}, a la izquierda.`;
const REASON = "El dueño pidió cambiar el código del portón";

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const house = (member: Member) =>
  wsApi(ctx, member, "GET", team.workspaceId, `/properties/${houseId}/house`);
const save = (member: Member, body: object) =>
  wsApi(ctx, member, "PUT", team.workspaceId, `/properties/${houseId}/house`, body);

/** The form's body from what the caller reads; support's has no note unless it writes one. */
async function bodyFrom(member: Member, changes: object = {}) {
  const data = (await house(member)).json<HouseData>();
  return {
    version: data.version,
    checkInTime: data.checkInTime,
    checkoutTime: data.checkoutTime,
    wifi: { network: data.wifi.network },
    accessMethod: data.accessMethod,
    ...(member === team.owner ? { checkInNote: data.checkInNote } : {}),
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
    healthCenter: data.healthCenter,
    ...changes,
  };
}

function expectNoValue(text: string, values = [GATE, NEW_GATE, WIFI, NEW_WIFI, NOTE]) {
  for (const value of values) expect(text).not.toContain(value);
}

beforeAll(async () => {
  ical = await startIcalServer(certificateDir);
  ctx = await createTestApp(inject("databaseUrl"), {
    SANDBOX_TEST_ALLOW_HOST: ical.host,
    SANDBOX_TEST_CA_FILE: ical.caFile,
  });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, tag);
  const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
    ...READY_FACTS,
    name: `Casa Guarumo ${tag}`,
  });
  expect(created.statusCode, created.body).toBe(201);
  houseId = created.json<PropertyDetail>().id;
  const saved = await save(
    team.owner,
    await bodyFrom(team.owner, {
      accessMethod: "gate",
      gateCode: GATE,
      wifi: { network: "CasaGuarumo", password: { value: WIFI, public: false } },
      checkInNote: NOTE,
    }),
  );
  expect(saved.statusCode, saved.body).toBe(200);
  ical.setFeed("support-feed", [
    { uid: "s-1@fixture.test", start: day(5), end: day(8), summary: "Reserved" },
    { uid: "s-2@fixture.test", start: day(15), end: day(17), summary: "Reserved" },
  ]);
  staff = await supportStaff(ctx, db);
  await enter(ctx, db, staff, team.workspaceId, REASON);
  accessId = (await openAccessId(db, staff.userId))!;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
  await ical.close();
  rmSync(certificateDir, { recursive: true, force: true });
});

describe("codes, Wi-Fi and the note as support (FR-C15)", () => {
  it("reads whether each is set, never a value", async () => {
    const response = await house(staff);
    expect(response.statusCode, response.body).toBe(200);
    const data = response.json<HouseData>();
    expect(data.codes.gate).toMatchObject({ set: true });
    expect(data.wifi.password).toMatchObject({ set: true, public: false });
    expect(data.checkInNote).toBeNull();
    expect(data.checkInNoteSet).toBe(true);
    expectNoValue(response.body);
    // Support reads no stays, so it never learns the house holds the public example.
    expect(data.publicExample).toBe(false);
  });

  it("replaces a code with nothing of it in the answer, the records or the logs", async () => {
    const logs = captureLogs();
    const response = await save(staff, await bodyFrom(staff, { gateCode: NEW_GATE }));
    logs.stop();
    expect(response.statusCode, response.body).toBe(200);
    expectNoValue(response.body);
    expectNoValue(logs.text());
    // The note still holds the old code: support only compares it with what it sent (B3).
    expect(response.json<HouseDataSaved>().warnings.noteHasCode).toBe(false);
    const { rows } = await db.query<{ check_in_note: string }>(
      `SELECT check_in_note FROM property WHERE id = $1`,
      [houseId],
    );
    expect(rows[0]!.check_in_note).toBe(NOTE);

    const changes = await supportChanges(db, accessId);
    expect(changes.some((change) => change.target_kind === "restricted_value")).toBe(true);
    const field = changes.find((change) => change.target_kind === "restricted_value")!;
    expect(field.after).toMatchObject({ value_ciphertext: "changed" });
    expectNoValue(JSON.stringify(changes));

    const { rows: events } = await db.query<{ type: string; metadata: Record<string, unknown> }>(
      `SELECT type, metadata FROM security_event
        WHERE workspace_id = $1 AND metadata ->> 'supportAccessId' = $2`,
      [team.workspaceId, accessId],
    );
    expect(events.map((event) => event.type)).toContain("restricted_value.changed");
    expectNoValue(JSON.stringify(events));

    const { rows: access } = await db.query<{ changed: boolean; changed_property_ids: string[] }>(
      `SELECT changed, changed_property_ids FROM support_access WHERE id = $1`,
      [accessId],
    );
    expect(access[0]).toEqual({ changed: true, changed_property_ids: [houseId] });
  });

  it("never clears a code, the password or the note it cannot see", async () => {
    for (const changes of [
      { gateCode: null },
      { checkInNote: null },
      { wifi: { network: "CasaGuarumo", password: { value: null, public: false } } },
    ]) {
      const response = await save(staff, await bodyFrom(staff, changes));
      expect(response.statusCode, JSON.stringify(changes)).toBe(422);
      expect(response.json()).toMatchObject({ code: "support_value_required" });
    }
  });

  it("never makes the Wi-Fi password public, and keeps a shared one shared with its new value (B1)", async () => {
    const wifiRow = () =>
      db.query<{ public_value: string | null; value_ciphertext: Buffer | null }>(
        `SELECT public_value, value_ciphertext FROM restricted_value
          WHERE property_id = $1 AND kind = 'wifi_password'`,
        [houseId],
      );
    for (const password of [{ public: true }, { value: NEW_WIFI, public: true }]) {
      const shared = await save(
        staff,
        await bodyFrom(staff, { wifi: { network: "CasaGuarumo", password } }),
      );
      expect(shared.statusCode, shared.body).toBe(403);
      expect(shared.json()).toMatchObject({ code: "forbidden" });
      expectNoValue(shared.body);
      expect((await wifiRow()).rows[0]!.public_value).toBeNull();
    }

    // The host shared it before; support replaces it, and the new one is the one shared.
    await db.query(
      `UPDATE restricted_value SET public_value = $2, value_ciphertext = NULL, data_key_id = NULL
        WHERE property_id = $1 AND kind = 'wifi_password'`,
      [houseId, WIFI],
    );
    const typed = await save(
      staff,
      await bodyFrom(staff, {
        wifi: { network: "CasaGuarumo", password: { value: NEW_WIFI, public: true } },
      }),
    );
    expect(typed.statusCode, typed.body).toBe(200);
    expectNoValue(typed.body);
    expect(typed.json<HouseDataSaved>().wifi.password).toMatchObject({ set: true, public: true });
    expect((await wifiRow()).rows[0]).toEqual({ public_value: NEW_WIFI, value_ciphertext: null });
    expectNoValue(JSON.stringify(await supportChanges(db, accessId)));
  });

  it("writes the note without reading it, and its warning looks only at the codes sent (B3)", async () => {
    const guess = `Prueba ${NEW_GATE}`;
    const noCode = await save(staff, await bodyFrom(staff, { checkInNote: guess }));
    expect(noCode.statusCode, noCode.body).toBe(200);
    expect(noCode.json<HouseDataSaved>().warnings.noteHasCode).toBe(false);
    expect(noCode.json<HouseDataSaved>().checkInNote).toBeNull();
    expect(noCode.body).not.toContain(guess);

    const sent = String(830_000 + stamp);
    const withCode = await save(
      staff,
      await bodyFrom(staff, { gateCode: sent, checkInNote: `El portón: ${sent}` }),
    );
    expect(withCode.statusCode, withCode.body).toBe(200);
    expect(withCode.json<HouseDataSaved>().warnings.noteHasCode).toBe(true);
    const notes = (await supportChanges(db, accessId)).filter(
      (change) => change.target_kind === "property" && "check_in_note" in (change.after as object),
    );
    expect(notes.length).toBeGreaterThan(0);
    for (const change of notes) {
      expect(change.after).toMatchObject({ check_in_note: "changed" });
    }
    expect(JSON.stringify(notes)).not.toContain(sent);
  });

  it("previews the guest page with no Wi-Fi password and no note (B2)", async () => {
    const response = await wsApi(
      ctx,
      staff,
      "GET",
      team.workspaceId,
      `/properties/${houseId}/guide/preview?view=stay`,
    );
    expect(response.statusCode, response.body).toBe(200);
    const preview = response.json<GuidePreview>();
    expect(preview.guide.wifi.password).toBeNull();
    expect(preview.guide.checkIn.note).toBeNull();
    expectNoValue(response.body);
    const owner = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${houseId}/guide/preview?view=stay`,
    );
    expect(owner.json<GuidePreview>().guide.wifi.password).toBe(NEW_WIFI);
  });
});

describe("calendars as support (FR-C16, B4)", () => {
  let feedId = "";

  it("adds a calendar with no stays in the request and queues the refresh", async () => {
    const response = await wsApi(
      ctx,
      staff,
      "POST",
      team.workspaceId,
      `/properties/${houseId}/calendar-feeds`,
      { url: ical.url("support-feed"), channel: "airbnb" },
    );
    expect(response.statusCode, response.body).toBe(201);
    const created = response.json<CreatedCalendarFeed>();
    feedId = created.id;
    expect(created.upcomingStays).toEqual([]);
    expect(created.upcomingStayCount).toBe(2);
    expect(response.body).not.toContain("support-feed");
    const { rows: stays } = await db.query(`SELECT 1 FROM stay WHERE calendar_feed_id = $1`, [
      feedId,
    ]);
    expect(stays).toHaveLength(0);
    const { rows: jobs } = await db.query<{ singleton_key: string }>(
      `SELECT singleton_key FROM pgboss.job WHERE name = 'calendar.refresh' AND data->>'feedId' = $1`,
      [feedId],
    );
    expect(jobs).toEqual([{ singleton_key: `feed:${feedId}` }]);
    const { rows: feed } = await db.query<{ etag: string | null }>(
      `SELECT etag FROM calendar_feed WHERE id = $1`,
      [feedId],
    );
    expect(feed[0]!.etag).toBeNull();
  });

  it("lists calendars without their address, replaces one, and cannot remove one", async () => {
    const list = await wsApi(
      ctx,
      staff,
      "GET",
      team.workspaceId,
      `/properties/${houseId}/calendar-feeds`,
    );
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json<CalendarFeedList>().items.map((feed) => feed.id)).toContain(feedId);
    expect(list.body).not.toContain("support-feed");
    ical.setFeed("support-feed-2", [{ uid: "s-3@fixture.test", start: day(25), end: day(27) }]);
    const replaced = await wsApi(
      ctx,
      staff,
      "PATCH",
      team.workspaceId,
      `/calendar-feeds/${feedId}`,
      {
        url: ical.url("support-feed-2"),
      },
    );
    expect(replaced.statusCode, replaced.body).toBe(200);
    expect(replaced.body).not.toContain("support-feed");
    const removed = await wsApi(
      ctx,
      staff,
      "DELETE",
      team.workspaceId,
      `/calendar-feeds/${feedId}`,
    );
    expect(removed.statusCode).toBe(404);
    const changes = JSON.stringify(await supportChanges(db, accessId));
    expect(changes).toContain('"url_ciphertext":"changed"');
    expect(changes).not.toContain("support-feed");
  });
});

describe("what the host sees of support (FR-C18, FR-C22)", () => {
  it("shows «Guidesk» for a version published in support, and the members' names otherwise", async () => {
    const { rows: guides } = await db.query<{ id: string }>(
      `SELECT id FROM guide WHERE property_id = $1`,
      [houseId],
    );
    const guideId = guides[0]!.id;
    await db.query(
      `INSERT INTO guide_version (workspace_id, guide_id, number, cause, snapshot, snapshot_schema,
         languages, published_by, published_at)
       VALUES ($1, $2, 901, 'publish', '{"schema":1,"languages":["es"],"sections":[]}', 1, ARRAY['es'], $3, now()),
              ($1, $2, 902, 'publish', '{"schema":1,"languages":["es"],"sections":[]}', 1, ARRAY['es'], $4, now())`,
      [team.workspaceId, guideId, staff.userId, team.owner.userId],
    );
    for (const member of [team.owner, staff]) {
      const response = await wsApi(
        ctx,
        member,
        "GET",
        team.workspaceId,
        `/properties/${houseId}/guide/versions`,
      );
      expect(response.statusCode, response.body).toBe(200);
      const items = response.json<GuideVersionList>().items;
      expect(items.find((item) => item.number === 901)?.publishedBy).toBe("Guidesk");
      expect(items.find((item) => item.number === 902)?.publishedBy).not.toBe("Guidesk");
      expect(response.body).not.toContain(staff.email);
    }
  });

  it("shows the entry with its reason and every support event as «Guidesk» in the owner's log", async () => {
    const response = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      "/security-events?limit=100",
    );
    expect(response.statusCode, response.body).toBe(200);
    const events = response.json<SecurityEventPage>().events;
    const opened = events.find(
      (event) =>
        event.type === "support.access_opened" && event.metadata.supportAccessId === accessId,
    );
    expect(opened).toMatchObject({ actor: null, supportReason: REASON });
    const inSupport = events.filter((event) => event.metadata.supportAccessId === accessId);
    expect(inSupport.length).toBeGreaterThan(2);
    for (const event of inSupport) expect(event.actor).toBeNull();
    expect(response.body).not.toContain(staff.email);
    expectNoValue(response.body);
  });

  it("records the houses it changed, and a shared block apart, for the owner's email", async () => {
    const block = await wsApi(ctx, staff, "POST", team.workspaceId, "/shared-blocks", {
      sectionKind: "house_rules",
      name: `Reglas ${tag}`,
    });
    expect(block.statusCode, block.body).toBe(201);
    const { rows } = await db.query<{ changed_property_ids: string[]; changed_outside: string[] }>(
      `SELECT changed_property_ids, changed_outside FROM support_access WHERE id = $1`,
      [accessId],
    );
    expect(rows[0]!.changed_property_ids).toEqual([houseId]);
    expect(rows[0]!.changed_outside).toContain("shared_block");
  });

  it("records no change for an access that only reads", async () => {
    const reader = await supportStaff(ctx, db);
    await enter(ctx, db, reader, team.workspaceId, "Solo mirar la guía");
    const readerAccess = (await openAccessId(db, reader.userId))!;
    for (const path of [
      `/properties/${houseId}`,
      `/properties/${houseId}/house`,
      `/properties/${houseId}/guide`,
      `/properties/${houseId}/guide/preview`,
    ]) {
      const response = await wsApi(ctx, reader, "GET", team.workspaceId, path);
      expect(response.statusCode, `${path} ${response.body}`).toBe(200);
    }
    const { rows } = await db.query<{ changed: boolean }>(
      `SELECT changed FROM support_access WHERE id = $1`,
      [readerAccess],
    );
    expect(rows[0]!.changed).toBe(false);
    expect(await supportChanges(db, readerAccess)).toEqual([]);
  });
});
