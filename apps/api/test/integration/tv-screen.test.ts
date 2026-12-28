import { createHash, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { ShareOverview, TvLinkCopy, TvView } from "@guidesk/contracts";
import { tvTicket } from "@guidesk/domain/tv-ticket";
import { systemQuery } from "./helpers.js";
import { addStay, guest, guideApi, publishedGuide, type PublishedGuide } from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp, GUIDE_URL } from "./test-app.js";

/**
 * Spec 040 Part I (design D3, C1–C4): the house's TV link from Compartir, pairing a TV (free only
 * for a link never paired, otherwise one screen per window, five at most), what the TV shows,
 * the QR's ticket, the picture and the limits. All data is fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
const houses: Record<string, PublishedGuide> = {};

/** The test app's ticket key, derived as the API derives it from its secret. */
const TICKET_KEY = Buffer.from(
  hkdfSync("sha256", "test-secret-".padEnd(48, "x"), Buffer.alloc(0), "guidesk tv ticket v1", 32),
);
const LINK_URL = new RegExp(`^${GUIDE_URL}/tv/([0-9a-z]{4}-){3}[0-9a-z]{4}$`);

const randomIp = () =>
  `10.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;

const share = (house: string, suffix = "", method: "GET" | "POST" = "GET", body?: object) =>
  guideApi(ctx, team.owner, team, houses[house]!.propertyId, method, `/share${suffix}`, body);

async function copyLink(house: string): Promise<string> {
  const response = await share(house, "/tv/link", "POST");
  expect(response.statusCode, response.body).toBe(200);
  const { url } = response.json() as TvLinkCopy;
  expect(url).toMatch(LINK_URL);
  return url.split("/tv/")[1]!;
}

async function overview(house: string) {
  return ((await share(house)).json() as ShareOverview).tv!;
}

const cookieOf = (response: { headers: Record<string, unknown> }) => {
  const raw = response.headers["set-cookie"];
  const value = Array.isArray(raw) ? (raw[0] as string) : (raw as string | undefined);
  return value ? value.split(";")[0]! : undefined;
};

function view(link: string, options: { cookie?: string; ip?: string } = {}) {
  return guest(ctx, "POST", "/api/v1/guest/tv/view", {
    payload: { link },
    ...(options.cookie ? { cookie: options.cookie } : {}),
    ...(options.ip ? { headers: { "x-forwarded-for": options.ip } } : {}),
  });
}

async function screenOf(link: string, cookie?: string): Promise<TvView> {
  const response = await view(link, cookie ? { cookie } : {});
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as TvView;
}

/** «Usar este televisor»: the TV page's plain form, posted from the guide's origin. */
function pair(link: string, cookie?: string) {
  return ctx.fastify.inject({
    method: "POST",
    url: "/api/v1/guest/tv/pair",
    headers: {
      origin: GUIDE_URL,
      "x-forwarded-for": randomIp(),
      "content-type": "application/x-www-form-urlencoded",
      ...(cookie ? { cookie } : {}),
    },
    payload: new URLSearchParams({ link }).toString(),
  });
}

function image(link: string, cookie?: string) {
  return guest(ctx, "POST", "/api/v1/guest/tv/image", {
    payload: { link },
    ...(cookie ? { cookie } : {}),
  });
}

async function screens(house: string, active = true) {
  const { rows } = await db.query<{ id: string; kind: string; removed_at: Date | null }>(
    `SELECT id, kind, removed_at FROM tv_screen_device WHERE property_id = $1
       ${active ? "AND removed_at IS NULL" : ""} ORDER BY paired_at`,
    [houses[house]!.propertyId],
  );
  return rows;
}

async function events(type: string, propertyId?: string) {
  const { rows } = await db.query<{ metadata: Record<string, unknown> }>(
    `SELECT metadata FROM security_event WHERE workspace_id = $1 AND type = $2
       ${propertyId ? "AND target_id = $3" : ""} ORDER BY occurred_at`,
    propertyId ? [team.workspaceId, type, propertyId] : [team.workspaceId, type],
  );
  return rows.map((row) => row.metadata);
}

/** A screen paired straight in the database, for the limit tests. */
async function seedScreens(house: string, count: number) {
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM tv_screen WHERE property_id = $1 AND status = 'active'`,
    [houses[house]!.propertyId],
  );
  for (let index = 0; index < count; index += 1) {
    await db.query(
      `INSERT INTO tv_screen_device (workspace_id, property_id, tv_screen_id, kind, cookie_hash)
       VALUES ($1, $2, $3, 'page', $4)`,
      [
        team.workspaceId,
        houses[house]!.propertyId,
        rows[0]!.id,
        createHash("sha256").update(randomUUID()).digest("hex"),
      ],
    );
  }
}

const ticketFor = (deviceId: string, stayId: string, minutes = 10) =>
  tvTicket(
    { screenId: deviceId, stayId, expiresAt: new Date(Date.now() + minutes * 60_000) },
    TICKET_KEY,
  );

const exchange = (ticket: string, options: { cookie?: string; ip?: string } = {}) =>
  guest(ctx, "POST", "/api/v1/guest/tv-tickets", {
    payload: { ticket },
    ...(options.cookie ? { cookie: options.cookie } : {}),
    ...(options.ip ? { headers: { "x-forwarded-for": options.ip } } : {}),
  });

/** Sets this hour's count of an address's bucket, keyed as the guest routes key the address. */
async function spent(bucket: string, ip: string, count: number) {
  const key = createHash("sha256").update(`guest-ip:${ip}`).digest("hex");
  await db.query(
    `INSERT INTO rate_limit_bucket (key, window_start, count)
     VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), $2)
     ON CONFLICT (key, window_start) DO UPDATE SET count = EXCLUDED.count`,
    [`${bucket}:ip:${key}`, count],
  );
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "tvscreen");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  for (const name of ["tele", "quitar", "cambio", "cinco", "carrera", "imagen"]) {
    houses[name] = await publishedGuide(ctx, team, { name: `Casa ${name}` });
  }
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("«Pantalla del televisor» in Compartir (FR-I01, FR-I09)", () => {
  it("makes one link per house on the first copy, kept only as its hash and ciphertext", async () => {
    expect(await overview("tele")).toEqual({
      hasLink: false,
      needsWindow: false,
      pairingOpenUntil: null,
      screens: [],
      limit: 5,
    });
    const link = await copyLink("tele");
    expect(await copyLink("tele")).toBe(link);
    expect(await events("guide.tv_link_copied", houses.tele!.propertyId)).toHaveLength(2);
    const { rows } = await db.query<{ token_hash: string; token_ciphertext: Buffer }>(
      `SELECT token_hash, token_ciphertext FROM tv_screen WHERE property_id = $1`,
      [houses.tele!.propertyId],
    );
    expect(rows).toHaveLength(1);
    const plain = link.replaceAll("-", "");
    expect(rows[0]!.token_hash).toBe(createHash("sha256").update(plain).digest("hex"));
    expect(rows[0]!.token_ciphertext.toString("latin1")).not.toContain(plain);
    expect(await overview("tele")).toMatchObject({ hasLink: true, needsWindow: false });
  });

  it("refuses agents, and asks owners and admins for a recent sign-in", async () => {
    const propertyId = houses.tele!.propertyId;
    for (const suffix of ["/tv/link", "/tv/link/replace", "/tv/pairing"]) {
      const refused = await guideApi(ctx, team.agent, team, propertyId, "POST", `/share${suffix}`, {
        confirm: true,
      });
      expect(refused.statusCode, suffix).toBe(403);
    }
    const agentView = (
      await guideApi(ctx, team.agent, team, propertyId, "GET", "/share")
    ).json() as ShareOverview;
    expect(agentView.tv).toBeUndefined();
    await db.query(
      `UPDATE session_assurance SET strong_auth_at = now() - interval '1 hour' WHERE user_id = $1`,
      [team.admin.userId],
    );
    for (const suffix of ["/tv/link", "/tv/link/replace", "/tv/pairing"]) {
      const stale = await guideApi(ctx, team.admin, team, propertyId, "POST", `/share${suffix}`, {
        confirm: true,
      });
      expect(stale.statusCode, suffix).toBe(403);
      expect(stale.json()).toMatchObject({ code: "step_up_required" });
    }
    const unconfirmed = await share("tele", "/tv/link/replace", "POST", {});
    expect(unconfirmed.statusCode).toBe(422);
  });
});

describe("pairing a TV (FR-I02 to FR-I04, C1 to C3)", () => {
  it("never pairs on a view: the page offers «Usar este televisor» and writes nothing", async () => {
    const link = await copyLink("tele");
    const response = await view(link);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toMatchObject({ name: "Casa tele", screen: "pair", qr: null });
    expect(await screens("tele", false)).toEqual([]);
  });

  it("pairs the first TV of a link never paired without the window", async () => {
    const link = await copyLink("tele");
    const response = await pair(link);
    expect(response.statusCode).toBe(303);
    expect(response.headers.location).toBe(`/tv/${link}`);
    const setCookie = String(response.headers["set-cookie"]);
    expect(setCookie).toMatch(/^guidesk_tv=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=34560000/);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    const tv = cookieOf(response)!;
    expect(await screens("tele")).toMatchObject([{ kind: "page" }]);
    expect(await events("guide.tv_screen_paired", houses.tele!.propertyId)).toEqual([
      { propertyId: houses.tele!.propertyId, kind: "page", window: false },
    ]);
    // No stay now: the TV shows the house without a QR.
    expect(await screenOf(link, tv)).toMatchObject({ screen: "paired", qr: null });
    // Posting again from the paired TV keeps its one screen.
    expect(cookieOf(await pair(link, tv))).toBeUndefined();
    expect(await screens("tele")).toHaveLength(1);
  });

  it("needs the window for any other TV, and each window pairs one", async () => {
    const link = await copyLink("tele");
    const refused = await pair(link);
    expect(refused.statusCode).toBe(303);
    expect(cookieOf(refused)).toBeUndefined();
    expect(await screenOf(link)).toMatchObject({ screen: "closed", qr: null });
    expect(await overview("tele")).toMatchObject({ needsWindow: true, pairingOpenUntil: null });

    const opened = await share("tele", "/tv/pairing", "POST");
    expect(opened.statusCode, opened.body).toBe(200);
    const until = new Date((opened.json() as { pairingOpenUntil: string }).pairingOpenUntil);
    expect(until.getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(until.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60_000);
    expect(await events("guide.tv_pairing_opened", houses.tele!.propertyId)).toHaveLength(1);
    expect(await screenOf(link)).toMatchObject({ screen: "pair" });

    expect(cookieOf(await pair(link))).toBeDefined();
    expect(await screens("tele")).toHaveLength(2);
    expect(await overview("tele")).toMatchObject({ pairingOpenUntil: null });
    expect(cookieOf(await pair(link))).toBeUndefined();
    expect(await screens("tele")).toHaveLength(2);
    expect((await events("guide.tv_screen_paired", houses.tele!.propertyId)).at(-1)).toEqual({
      propertyId: houses.tele!.propertyId,
      kind: "page",
      window: true,
    });
  });

  it("after «Quitar» of the only screen, the same link needs the window again", async () => {
    const link = await copyLink("quitar");
    const tv = cookieOf(await pair(link))!;
    const [screen] = (await overview("quitar")).screens;
    expect(screen).toMatchObject({ kind: "page" });
    expect(screen!.pairedAt).toBeTruthy();
    expect(screen!.lastSeenAt).toBeTruthy();
    const removed = await share("quitar", `/tv/screens/${screen!.id}/remove`, "POST");
    expect(removed.statusCode, removed.body).toBe(204);
    expect(await events("guide.tv_screen_removed", houses.quitar!.propertyId)).toEqual([
      { propertyId: houses.quitar!.propertyId, kind: "page" },
    ]);
    expect(await screenOf(link, tv)).toMatchObject({ screen: "closed" });
    expect(cookieOf(await pair(link))).toBeUndefined();
    expect(await screens("quitar")).toEqual([]);
    const again = await share("quitar", `/tv/screens/${screen!.id}/remove`, "POST");
    expect(again.statusCode).toBe(404);
  });

  it("«Cambiar enlace» ends every screen and the old link; the new one pairs its first TV freely", async () => {
    const old = await copyLink("cambio");
    const tv = cookieOf(await pair(old))!;
    const replaced = await share("cambio", "/tv/link/replace", "POST", { confirm: true });
    expect(replaced.statusCode, replaced.body).toBe(200);
    const link = (replaced.json() as TvLinkCopy).url.split("/tv/")[1]!;
    expect(link).not.toBe(old);
    expect(await events("guide.tv_link_replaced", houses.cambio!.propertyId)).toEqual([
      { propertyId: houses.cambio!.propertyId, screens: 1 },
    ]);
    expect((await view(old, { cookie: tv })).statusCode).toBe(404);
    expect(await screens("cambio")).toEqual([]);
    expect(await screenOf(link, tv)).toMatchObject({ screen: "pair" });
    expect(cookieOf(await pair(link))).toBeDefined();
    expect(await screens("cambio")).toHaveLength(1);
    expect(await overview("cambio")).toMatchObject({ hasLink: true, needsWindow: true });
  });

  it("pairs one TV when many post at once on a link never paired", async () => {
    const link = await copyLink("carrera");
    const results = await Promise.all(Array.from({ length: 6 }, () => pair(link)));
    expect(results.filter((result) => cookieOf(result)).length).toBe(1);
    expect(await screens("carrera")).toHaveLength(1);
  });

  it("never pairs a sixth screen, even when several post at once inside a window", async () => {
    const link = await copyLink("cinco");
    await seedScreens("cinco", 4);
    await db.query(
      `UPDATE tv_screen SET pairing_open_until = now() + interval '10 minutes'
        WHERE property_id = $1 AND status = 'active'`,
      [houses.cinco!.propertyId],
    );
    await Promise.all(Array.from({ length: 6 }, () => pair(link)));
    expect(await screens("cinco")).toHaveLength(5);
    expect((await share("cinco", "/tv/pairing", "POST")).statusCode).toBe(200);
    expect(await screenOf(link)).toMatchObject({ screen: "full" });
    expect(cookieOf(await pair(link))).toBeUndefined();
    expect(await screens("cinco")).toHaveLength(5);
    expect(await overview("cinco")).toMatchObject({ limit: 5 });
    expect((await overview("cinco")).screens).toHaveLength(5);
  });

  it("pairs a picture-only screen on its first load inside the window, never freely", async () => {
    const link = await copyLink("imagen");
    const outside = await image(link);
    expect(outside.statusCode).toBe(200);
    expect(outside.headers["content-type"]).toBe("image/png");
    expect(outside.headers["cache-control"]).toBe("no-store");
    expect(outside.headers["set-cookie"]).toBeUndefined();
    const png = outside.rawPayload;
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1920, 1080]);
    expect(await screens("imagen", false)).toEqual([]);

    expect((await share("imagen", "/tv/pairing", "POST")).statusCode).toBe(200);
    const inside = await image(link);
    expect(cookieOf(inside)).toBeDefined();
    expect(await screens("imagen")).toMatchObject([{ kind: "image" }]);
    expect(await events("guide.tv_screen_paired", houses.imagen!.propertyId)).toEqual([
      { propertyId: houses.imagen!.propertyId, kind: "image", window: true },
    ]);
  });
});

describe("what the TV shows and its QR (FR-I05, FR-I06, C4)", () => {
  let link: string;
  let tv: string;
  let deviceId: string;
  let stayId: string;

  beforeAll(async () => {
    link = await copyLink("tele");
    await share("tele", "/tv/pairing", "POST");
    tv = cookieOf(await pair(link))!;
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM tv_screen_device WHERE property_id = $1 AND removed_at IS NULL
        ORDER BY paired_at DESC LIMIT 1`,
      [houses.tele!.propertyId],
    );
    deviceId = rows[0]!.id;
    stayId = await addStay(ctx, team, houses.tele!.propertyId, -1, 3);
  });

  it("shows the QR on a paired TV during a stay, and only the house to anyone else", async () => {
    const paired = await screenOf(link, tv);
    expect(paired.screen).toBe("paired");
    expect(paired.qr?.path).toMatch(/^M/);
    expect(JSON.stringify(paired)).not.toMatch(/guestName|checkInDate|checkoutDate/);
    expect(await screenOf(link)).toMatchObject({ screen: "closed", qr: null });
    const { rows } = await db.query(`SELECT 1 FROM guide_session WHERE property_id = $1`, [
      houses.tele!.propertyId,
    ]);
    expect(rows).toHaveLength(0);
  });

  it("opens the stay's guide from the QR's ticket, as one of the stay's devices", async () => {
    const response = await exchange(ticketFor(deviceId, stayId));
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(cookieOf(response)).toBeDefined();
    expect((response.json() as { guideUrl: string }).guideUrl).toContain(houses.tele!.publicId);
    const { rows } = await db.query(
      `SELECT 1 FROM guide_session s JOIN stay_link l ON l.id = s.stay_link_id
        WHERE l.stay_id = $1`,
      [stayId],
    );
    expect(rows).toHaveLength(1);
  });

  it("marks the QR's session as the TV's: it can't share the link until the guest's link opens it", async () => {
    const opened = await exchange(ticketFor(deviceId, stayId));
    const cookie = cookieOf(opened)!;
    const origin = async () => {
      const hash = createHash("sha256").update(cookie.split("=")[1]!).digest("hex");
      const { rows } = await db.query<{ opened_by: string | null }>(
        `SELECT opened_by FROM guide_session WHERE cookie_hash = $1`,
        [hash],
      );
      return rows[0]?.opened_by;
    };
    expect(await origin()).toBe("tv");
    const shareLink = () =>
      guest(ctx, "POST", "/api/v1/guest/share-link", {
        payload: { publicId: houses.tele!.publicId },
        cookie,
      });
    expect((await shareLink()).statusCode).toBe(404);
    // Spec 044 FR-C05: the guest's own link raises it; the QR again never lowers it.
    const copied = await share("tele", `/stays/${stayId}/link`, "POST");
    expect(copied.statusCode, copied.body).toBe(200);
    const token = (copied.json() as { url: string }).url.split("/s/")[1]!;
    const viaLink = await guest(ctx, "POST", "/api/v1/guest/stay-sessions", {
      payload: { token },
      cookie,
    });
    expect(viaLink.statusCode, viaLink.body).toBe(200);
    expect(await origin()).toBe("stay_link");
    expect((await exchange(ticketFor(deviceId, stayId), { cookie })).statusCode).toBe(200);
    expect(await origin()).toBe("stay_link");
    expect((await shareLink()).statusCode).toBe(200);
  });

  it("refuses an expired, altered or foreign ticket, and one for another stay", async () => {
    const later = await addStay(ctx, team, houses.tele!.propertyId, 20, 2);
    const good = ticketFor(deviceId, stayId);
    const altered = `${good.slice(0, 10)}${good[10] === "A" ? "B" : "A"}${good.slice(11)}`;
    const foreign = tvTicket(
      { screenId: deviceId, stayId, expiresAt: new Date(Date.now() + 60_000) },
      randomBytes(32),
    );
    for (const ticket of [ticketFor(deviceId, stayId, -1), altered, foreign]) {
      expect((await exchange(ticket)).statusCode).toBe(404);
    }
    expect((await exchange(ticketFor(deviceId, later))).statusCode).toBe(404);
    expect((await exchange(ticketFor(randomUUID(), stayId))).statusCode).toBe(404);
  });

  it("counts QR tickets and stay links apart, 60 an hour each per address", async () => {
    const ip = randomIp();
    const token = () =>
      guest(ctx, "POST", "/api/v1/guest/stay-sessions", {
        payload: { token: randomBytes(32).toString("base64url") },
        headers: { "x-forwarded-for": ip },
      });
    await spent("guest-exchange", ip, 59);
    expect((await token()).statusCode).toBe(404);
    expect((await token()).statusCode).toBe(429);
    // The stay links' bucket is full; the TV's QR keeps its own.
    expect((await exchange(ticketFor(deviceId, stayId), { ip })).statusCode).toBe(200);
    await spent("guest-tv-ticket", ip, 59);
    expect((await exchange(ticketFor(deviceId, stayId), { ip })).statusCode).toBe(200);
    expect((await exchange(ticketFor(deviceId, stayId), { ip })).statusCode).toBe(429);
  });

  it("hides the QR once the stay's link is revoked, and refuses its tickets", async () => {
    const other = await copyLink("quitar");
    await share("quitar", "/tv/pairing", "POST");
    const otherTv = cookieOf(await pair(other))!;
    const otherStay = await addStay(ctx, team, houses.quitar!.propertyId, -1, 3);
    expect((await screenOf(other, otherTv)).qr).not.toBeNull();
    const copied = await share("quitar", `/stays/${otherStay}/link`, "POST");
    expect(copied.statusCode, copied.body).toBe(200);
    const revoked = await share("quitar", `/stays/${otherStay}/link/revoke`, "POST");
    expect(revoked.statusCode, revoked.body).toBeLessThan(300);
    expect((await screenOf(other, otherTv)).qr).toBeNull();
  });

  it("refuses a ticket from a removed screen", async () => {
    const ticket = ticketFor(deviceId, stayId);
    const removed = await share("tele", `/tv/screens/${deviceId}/remove`, "POST");
    expect(removed.statusCode).toBe(204);
    expect((await exchange(ticket)).statusCode).toBe(404);
    expect(await screenOf(link, tv)).toMatchObject({ screen: "closed", qr: null });
  });
});

describe("the TV's limits (FR-I08)", () => {
  it("refuses an address that tried 20 unknown links, even for a real one", async () => {
    const link = await copyLink("tele");
    const ip = randomIp();
    for (let tried = 0; tried < 20; tried += 1) {
      const unknown = Array.from(randomBytes(16), (byte) => "0123456789abcdef"[byte % 16]).join("");
      expect((await view(unknown, { ip })).statusCode).toBe(404);
    }
    const limited = await view(link, { ip });
    expect(limited.statusCode).toBe(429);
    expect((await view(link)).statusCode).toBe(200);
  });

  it("answers 429 after 600 views an hour from one address", async () => {
    const link = await copyLink("tele");
    const ip = randomIp();
    const key = createHash("sha256").update(`guest-ip:${ip}`).digest("hex");
    await db.query(
      `INSERT INTO rate_limit_bucket (key, window_start, count)
       VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), 600)`,
      [`guest-tv:ip:${key}`],
    );
    expect((await view(link, { ip })).statusCode).toBe(429);
    expect((await view(link)).statusCode).toBe(200);
  });
});
