import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuestBenefitsMe, GuestGuide } from "@guidesk/contracts";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  guideApi,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp, GUIDE_URL } from "./test-app.js";

/**
 * Spec 044 Part C (FR-C04, FR-C05) and the auditor's conditions of 2026-12-27: a guest's device
 * gets its own stay link to share with the group. The URL only, the session's own active link,
 * inside the Benefits window, only for a session the stay link or the booking's code opened; one
 * 404 for every refusal; never stored or logged; rate limited. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let other: PublishedGuide;

/** Iceland, a country no other test file uses (they share one database). */
const PLACE = {
  country: "IS",
  timeZone: "Atlantic/Reykjavik",
  pin: { latitude: 64.14, longitude: -21.94 },
};

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 2 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "share-link");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  await insertBusiness(db, { name: "Kaffi Prueba", country: "IS", ...PLACE.pin });
  house = await publishedGuide(ctx, team, { name: "Casa Reikiavik", place: PLACE });
  other = await publishedGuide(ctx, team, { name: "Casa Otra", place: PLACE });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const share = (publicId: string, cookie?: string, headers: Record<string, string> = {}) =>
  guest(ctx, "POST", "/api/v1/guest/share-link", {
    payload: { publicId },
    headers,
    ...(cookie ? { cookie } : {}),
  });

/** A stay, its link copied by the owner, and a device on it. */
async function stayDevice(startOffset: number, nights = 3) {
  const stayId = await addStay(ctx, team, house.propertyId, startOffset, nights);
  const link = await copyStayLink(ctx, team, house.propertyId, stayId);
  const opened = await exchange(ctx, link.token);
  expect(opened.cookie).toBeTruthy();
  return { stayId, url: link.url, token: link.token, cookie: opened.cookie! };
}

async function originOf(cookie: string): Promise<string | null> {
  const hash = createHash("sha256").update(cookie.split("=")[1]!).digest("hex");
  const { rows } = await db.query<{ opened_by: string | null }>(
    `SELECT opened_by FROM guide_session WHERE cookie_hash = $1`,
    [hash],
  );
  return rows[0]?.opened_by ?? null;
}

async function setOrigin(cookie: string, origin: string | null): Promise<void> {
  const hash = createHash("sha256").update(cookie.split("=")[1]!).digest("hex");
  await db.query(`UPDATE guide_session SET opened_by = $1 WHERE cookie_hash = $2`, [origin, hash]);
}

/** The answer an unknown house gets: every refusal must look exactly like it. */
async function unknownHouse() {
  const response = await share("a".repeat(26));
  expect(response.statusCode).toBe(404);
  return response.json() as unknown;
}

describe("the session's own link (FR-C04)", () => {
  it("answers with the URL only, uncached, and sets no cookie", async () => {
    const device = await stayDevice(10);
    const response = await share(house.publicId, device.cookie);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ url: device.url });
    expect(device.url.startsWith(`${GUIDE_URL}/s/`)).toBe(true);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("lets a second phone open the same stay, with the same Benefits code", async () => {
    const first = await stayDevice(12);
    const { url } = (await share(house.publicId, first.cookie)).json() as { url: string };
    const second = await exchange(ctx, url.split("/s/")[1]!);
    expect(second.cookie).toBeTruthy();
    expect(second.cookie).not.toBe(first.cookie);
    const codeOf = async (cookie: string) =>
      (
        (
          await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${house.publicId}`, {
            cookie,
          })
        ).json() as GuestBenefitsMe
      ).code;
    expect(await codeOf(second.cookie!)).toEqual(await codeOf(first.cookie));
    // The second phone opened by the shared link may share it too.
    expect((await share(house.publicId, second.cookie!)).statusCode).toBe(200);
  });

  it("never touches the host's copy marks and logs an event without the URL", async () => {
    const device = await stayDevice(14);
    const before = await db.query(
      `SELECT last_copied_at, last_copied_by FROM stay_link WHERE stay_id = $1`,
      [device.stayId],
    );
    expect((await share(house.publicId, device.cookie)).statusCode).toBe(200);
    const after = await db.query(
      `SELECT last_copied_at, last_copied_by FROM stay_link WHERE stay_id = $1`,
      [device.stayId],
    );
    expect(after.rows).toEqual(before.rows);
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT * FROM security_event WHERE type = 'guide.stay_link_shared' AND target_id = $1`,
      [device.stayId],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      workspace_id: team.workspaceId,
      target_type: "stay",
      outcome: "success",
      metadata: { propertyId: house.propertyId, stayId: device.stayId },
    });
    expect(rows[0]!.actor_user_id ?? null).toBeNull();
    expect(JSON.stringify(rows[0])).not.toContain(device.token);
  });

  it("tells the guide data whether this session may share", async () => {
    const device = await stayDevice(16);
    const view = (
      await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}?lang=es`, {
        cookie: device.cookie,
      })
    ).json() as GuestGuide;
    expect(view.share).toEqual({ codeRequired: false });
    const anonymous = (
      await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}?lang=es`)
    ).json() as GuestGuide;
    expect(anonymous.share).toBeNull();
    await setOrigin(device.cookie, "tv");
    const fromTv = (
      await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}?lang=es`, {
        cookie: device.cookie,
      })
    ).json() as GuestGuide;
    expect(fromTv.share).toBeNull();
    expect(fromTv.benefits).not.toBeNull();
  });
});

describe("one 404 for every refusal (the auditor's condition 3)", () => {
  it("refuses without a session, with a foreign or malformed cookie, and on another house", async () => {
    const expected = await unknownHouse();
    const device = await stayDevice(20);
    const refusals = [
      await share(house.publicId),
      await share(house.publicId, `guidesk_guest=${"x".repeat(43)}`),
      await share(house.publicId, "guidesk_guest=nonsense"),
      await share(other.publicId, device.cookie),
    ];
    for (const response of refusals) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(expected);
    }
  });

  it("refuses a revoked link, a replaced one, a cancelled stay and the 31st day", async () => {
    const expected = await unknownHouse();
    const revoked = await stayDevice(22);
    await db.query(`UPDATE stay_link SET status = 'revoked', ended_at = now() WHERE stay_id = $1`, [
      revoked.stayId,
    ]);
    const replaced = await stayDevice(24);
    const regenerate = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "POST",
      `/share/stays/${replaced.stayId}/link/regenerate`,
    );
    expect(regenerate.statusCode, regenerate.body).toBe(200);
    const cancelled = await stayDevice(26);
    await db.query(`UPDATE stay SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [
      cancelled.stayId,
    ]);
    const late = await stayDevice(28);
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-40),
      crDate(-37),
      late.stayId,
    ]);
    for (const device of [revoked, replaced, cancelled, late]) {
      const response = await share(house.publicId, device.cookie);
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(expected);
    }
    // The replaced link's new device gets the new link, never the old one.
    const fresh = await exchange(ctx, (regenerate.json() as { url: string }).url.split("/s/")[1]!);
    const current = await share(house.publicId, fresh.cookie!);
    expect(current.statusCode).toBe(200);
    expect((current.json() as { url: string }).url).toBe(
      (regenerate.json() as { url: string }).url,
    );
  });

  it("works past the stay window while Benefits do (ADR-0017)", async () => {
    const device = await stayDevice(30);
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-6),
      crDate(-3),
      device.stayId,
    ]);
    const response = await share(house.publicId, device.cookie);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ url: device.url });
  });

  it("refuses a session the TV opened, and one of unknown origin", async () => {
    const expected = await unknownHouse();
    for (const origin of ["tv", null]) {
      const device = await stayDevice(32);
      await setOrigin(device.cookie, origin);
      const response = await share(house.publicId, device.cookie);
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(expected);
    }
  });

  it("answers only from the guide's origin", async () => {
    const device = await stayDevice(34);
    const response = await share(house.publicId, device.cookie, {
      origin: "https://example.com",
    });
    expect(response.statusCode).toBe(403);
  });
});

describe("where a session came from (FR-C05, the auditor's condition 11)", () => {
  it("records the stay link and the booking's code as the server saw them", async () => {
    const device = await stayDevice(40);
    expect(await originOf(device.cookie)).toBe("stay_link");
    const stayId = await addStay(ctx, team, house.propertyId, 44);
    await db.query(`UPDATE stay SET booking_reference = 'HMTEST0441' WHERE id = $1`, [stayId]);
    const reservation = await guest(ctx, "POST", "/api/v1/guest/stay-sessions/reservation", {
      payload: { publicId: house.publicId, reference: "HMTEST0441" },
    });
    expect(reservation.statusCode, reservation.body).toBe(200);
    const raw = reservation.headers["set-cookie"];
    const cookie = (Array.isArray(raw) ? raw[0] : raw)!.split(";")[0]!;
    expect(await originOf(cookie)).toBe("reservation");
    expect((await share(house.publicId, cookie)).statusCode).toBe(200);
  });

  it("raises an unknown or TV origin when the stay link opens it again, never the reverse", async () => {
    for (const origin of ["tv", null]) {
      const device = await stayDevice(46);
      await setOrigin(device.cookie, origin);
      const again = await exchange(ctx, device.token, device.cookie);
      expect(again.cookie).toBe(device.cookie);
      expect(await originOf(device.cookie)).toBe("stay_link");
    }
    const device = await stayDevice(48);
    await setOrigin(device.cookie, "reservation");
    await exchange(ctx, device.token, device.cookie);
    expect(await originOf(device.cookie)).toBe("reservation");
  });
});

describe("limits (the auditor's condition 7)", () => {
  it("allows 10 an hour per session", async () => {
    const device = await stayDevice(50);
    for (let n = 0; n < 10; n += 1) {
      expect((await share(house.publicId, device.cookie)).statusCode).toBe(200);
    }
    expect((await share(house.publicId, device.cookie)).statusCode).toBe(404);
  });

  it("allows 30 an hour per network address, refused requests included", async () => {
    const ip = "10.244.44.4";
    for (let n = 0; n < 30; n += 1) {
      expect((await share(house.publicId, undefined, { "x-forwarded-for": ip })).statusCode).toBe(
        404,
      );
    }
    const device = await stayDevice(52);
    const response = await share(house.publicId, device.cookie, { "x-forwarded-for": ip });
    expect(response.statusCode).toBe(404);
    expect((await share(house.publicId, device.cookie)).statusCode).toBe(200);
  });
});
