import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ModulesContainer } from "@nestjs/core";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import type {
  GuestChat,
  PostChatMessageResponse,
  ShareOverview,
  StayOverview,
} from "@guidesk/contracts";
import {
  EXAMPLE_STAY,
  EXAMPLE_STAY_CHAT_LIMIT_TEXT,
  STAY_LINK_DEVICE_LIMIT,
} from "@guidesk/domain";
import { EXAMPLE_STAY_ALLOWED } from "../../src/guest/example-stay.js";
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
import { createTestApp } from "./test-app.js";

/**
 * The stage's public example stay (spec 039, design D5 and the auditor's review): its link is on the
 * public home, so anyone opens it. No device limit, but 10 new devices per network an hour and
 * 24-hour sessions (condition 1); every guest write refused but the five allowed, listed from the
 * router (answer (b)); the chat's month ceiling and its own daily caps, each with a fixed answer and
 * no reply queued; and the portal can't change the stay, only its link. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let published: PublishedGuide;
let exampleId: string;
let exampleToken: string;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "examplestay");
  published = await publishedGuide(ctx, team, { name: "Casa Muestra" });
  exampleId = await addStay(ctx, team, published.propertyId, 0, 30);
  // Only the owner connection marks it, as the seed does (migration 0073).
  await db.query(`UPDATE stay SET public_example = true WHERE id = $1`, [exampleId]);
  exampleToken = (await copyStayLink(ctx, team, published.propertyId, exampleId)).token;
});

afterAll(async () => {
  // One example stay per database: leave none for the other files.
  await db.query(`UPDATE stay SET public_example = false WHERE id = $1`, [exampleId]);
  await db.close();
  await ctx.app.close();
});

/** A new device on the example stay, from its own random address. */
async function exampleDevice(): Promise<string> {
  const device = await exchange(ctx, exampleToken);
  expect(device.response.statusCode, device.response.body).toBe(200);
  expect(device.body.notice).toBeNull();
  return device.cookie!;
}

/** Exchanges a stay token from one address, like a browser behind it. */
function exchangeFrom(ip: string, token: string, cookie?: string) {
  return guest(ctx, "POST", "/api/v1/guest/stay-sessions", {
    payload: { token },
    headers: { "x-forwarded-for": ip },
    ...(cookie ? { cookie } : {}),
  });
}

function setCookieOf(response: { headers: Record<string, unknown> }): string | null {
  const raw = response.headers["set-cookie"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value : null;
}

describe("the example stay's devices (the auditor's condition 1)", () => {
  it("opens on more devices than a stay allows, each for 24 hours", async () => {
    for (let device = 0; device <= STAY_LINK_DEVICE_LIMIT; device += 1) {
      const opened = await exchange(ctx, exampleToken);
      expect(opened.response.statusCode, opened.response.body).toBe(200);
      expect(opened.body.notice).toBeNull();
      const maxAge = Number(/Max-Age=(\d+)/.exec(opened.setCookie ?? "")?.[1]);
      expect(maxAge).toBeLessThanOrEqual(EXAMPLE_STAY.sessionHours * 3600);
      expect(maxAge).toBeGreaterThan(EXAMPLE_STAY.sessionHours * 3600 - 60);
    }
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM guide_session s JOIN stay_link l ON l.id = s.stay_link_id
        WHERE l.stay_id = $1`,
      [exampleId],
    );
    expect(rows[0]!.n).toBeGreaterThan(STAY_LINK_DEVICE_LIMIT);
  });

  it("refuses the 11th new device from one network in an hour, and lets a known one back", async () => {
    // Eleven addresses in one IPv6 /64: one network.
    const address = (n: number) => `2001:db8:3900:7::${(n + 1).toString(16)}`;
    let first = "";
    for (let n = 0; n < EXAMPLE_STAY.devicesPerNetworkHour; n += 1) {
      const opened = await exchangeFrom(address(n), exampleToken);
      expect(opened.statusCode, opened.body).toBe(200);
      if (n === 0) first = setCookieOf(opened)!.split(";")[0]!;
    }
    const refused = await exchangeFrom(address(10), exampleToken);
    expect(refused.statusCode, refused.body).toBe(429);
    expect(refused.json()).toMatchObject({ code: "rate_limited" });
    expect(Number(refused.headers["retry-after"])).toBeGreaterThan(0);
    // A device that already has its session costs nothing.
    const back = await exchangeFrom(address(11), exampleToken, first);
    expect(back.statusCode, back.body).toBe(200);
    // Another network is not counted with this one.
    expect((await exchangeFrom("2001:db8:3900:8::1", exampleToken)).statusCode).toBe(200);
  });

  it("still stops a normal stay at its device limit", async () => {
    const stayId = await addStay(ctx, team, published.propertyId, 40);
    const { token } = await copyStayLink(ctx, team, published.propertyId, stayId);
    for (let device = 0; device < STAY_LINK_DEVICE_LIMIT; device += 1) {
      expect((await exchange(ctx, token)).body.notice).toBeNull();
    }
    expect((await exchange(ctx, token)).body.notice).toBe("device_limit");
  });

  it("treats a session older than 24 hours as none", async () => {
    const cookie = await exampleDevice();
    const session = () =>
      guest(ctx, "GET", `/api/v1/guest/session?publicId=${published.publicId}`, { cookie });
    expect((await session()).json()).not.toMatchObject({ state: "public" });
    await db.query(
      `UPDATE guide_session SET created_at = now() - interval '25 hours'
        WHERE cookie_hash = encode(sha256(convert_to($1, 'UTF8')), 'hex')`,
      [cookie.split("=")[1]],
    );
    expect((await session()).json()).toMatchObject({ state: "public" });
  });
});

interface Route {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  pattern: string;
  url: string;
  allowed: boolean;
}

/** Every guest write the router has, from the controllers under `v1/guest`. */
function guestWrites(): Route[] {
  const routes: Route[] = [];
  for (const module of ctx.app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const type = wrapper.metatype as (new (...args: never[]) => unknown) | undefined;
      if (!type) continue;
      const base = String(Reflect.getMetadata(PATH_METADATA, type) ?? "");
      if (!base.startsWith("v1/guest")) continue;
      for (const name of Object.getOwnPropertyNames(type.prototype)) {
        const handler = (type.prototype as Record<string, unknown>)[name];
        if (name === "constructor" || typeof handler !== "function") continue;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        if (path === undefined || method === undefined) continue;
        const verb = RequestMethod[method];
        if (verb === "GET" || verb === "HEAD" || verb === "OPTIONS") continue;
        const full = `/api/${[base, path].filter((part) => part && part !== "/").join("/")}`;
        routes.push({
          method: verb as Route["method"],
          pattern: `${verb} ${full}`,
          url: full.replace(/:[A-Za-z]+/g, randomUUID()),
          allowed: Reflect.getMetadata(EXAMPLE_STAY_ALLOWED, handler) === true,
        });
      }
    }
  }
  return routes.sort((a, b) => a.pattern.localeCompare(b.pattern));
}

/** Row counts of every table but the rate-limit buckets, which each request moves. */
async function footprint(): Promise<Record<string, number>> {
  const { rows: tables } = await db.query<{ name: string }>(
    `SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        AND table_name <> 'rate_limit_bucket' ORDER BY table_name`,
  );
  const counts: Record<string, number> = {};
  for (const { name } of tables) {
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${name}"`);
    counts[name] = rows[0]!.n;
  }
  return counts;
}

function send(route: Route, cookie: string) {
  return ctx.fastify.inject({
    method: route.method,
    url: route.url,
    headers: {
      origin: "http://127.0.0.1:3001",
      "x-forwarded-for": `10.39.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`,
      "content-type": "application/json",
      cookie,
    },
    payload: {},
  });
}

describe("guest writes on the example stay (the auditor's answer (b))", () => {
  it("allows only the session exchanges, opens, reveals, the shared link, verification and chat messages", () => {
    expect(
      guestWrites()
        .filter((route) => route.allowed)
        .map((route) => route.pattern),
    ).toEqual([
      "POST /api/v1/guest/chat/messages",
      "POST /api/v1/guest/opens",
      "POST /api/v1/guest/reveals",
      "POST /api/v1/guest/share-link",
      "POST /api/v1/guest/stay-sessions",
      "POST /api/v1/guest/stay-sessions/reservation",
      "POST /api/v1/guest/tv-tickets",
      "POST /api/v1/guest/verify",
    ]);
  });

  it("refuses every other guest write with 409 example_stay, writing nothing", async () => {
    const cookie = await exampleDevice();
    const refused = guestWrites().filter((route) => !route.allowed);
    // Today's: extras requests and their cancelling, bookings and their answers, missing purchases
    // and the TV's pages. A route added later is in this list too.
    expect(refused.length).toBeGreaterThanOrEqual(8);
    const before = await footprint();
    for (const route of refused) {
      const response = await send(route, cookie);
      expect(response.statusCode, `${route.pattern}: ${response.body}`).toBe(409);
      expect(response.json(), route.pattern).toMatchObject({ code: "example_stay" });
    }
    expect(await footprint()).toEqual(before);
  });

  it("lets the allowed writes through to their routes", async () => {
    const cookie = await exampleDevice();
    for (const route of guestWrites().filter((entry) => entry.allowed)) {
      const response = await send(route, cookie);
      expect(response.statusCode, route.pattern).not.toBe(409);
    }
    const reveal = await guest(ctx, "POST", "/api/v1/guest/reveals", {
      payload: { publicId: published.publicId, fieldId: published.lockboxId },
      cookie,
    });
    expect(reveal.statusCode, reveal.body).toBe(200);
    // Spec 044 (coordinator, item 10): its link is public already, so the group row works there.
    const shared = await guest(ctx, "POST", "/api/v1/guest/share-link", {
      payload: { publicId: published.publicId },
      cookie,
    });
    expect(shared.statusCode, shared.body).toBe(200);
    expect((shared.json() as { url: string }).url.split("/s/")[1]).toBe(exampleToken);
  });

  it("leaves a normal stay's writes alone", async () => {
    const stayId = await addStay(ctx, team, published.propertyId, 60);
    const { token } = await copyStayLink(ctx, team, published.propertyId, stayId);
    const { cookie } = await exchange(ctx, token);
    for (const route of guestWrites().filter((entry) => !entry.allowed)) {
      const response = await send(route, cookie!);
      expect(response.body, route.pattern).not.toContain("example_stay");
    }
  });
});

describe("the example stay's chat (design D5 §4)", () => {
  interface Device {
    stay: string;
    chat?: string;
  }

  /** Posts as a device (its stay session and, after its first message, its chat cookie). */
  async function say(device: Device, text: string) {
    const clientId = randomUUID();
    const response = await guest(ctx, "POST", "/api/v1/guest/chat/messages", {
      payload: { publicId: published.publicId, text, language: "es", clientId },
      cookie: [device.stay, device.chat].filter(Boolean).join("; "),
    });
    expect(response.statusCode, response.body).toBe(202);
    device.chat ??= setCookieOf(response)?.split(";")[0];
    return { clientId, ...(response.json() as PostChatMessageResponse) };
  }

  /** The reply jobs queued for the guest message with this client ID. */
  const queued = async (clientId: string) =>
    (
      await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM pgboss.job j
           JOIN chat_message m ON m.id::text = j.data->>'messageId'
          WHERE j.name = 'chat.reply' AND m.client_id = $1`,
        [clientId],
      )
    ).rows[0]!.n;

  it("answers past 5 messages a device and 30 a day with a fixed text, queuing no reply", async () => {
    const first: Device = { stay: await exampleDevice() };
    const sent = [];
    for (let n = 0; n < EXAMPLE_STAY.chatMessagesPerDevice; n += 1) {
      sent.push(await say(first, `¿Pregunta ${n + 1}?`));
    }
    expect(sent.every((message) => message.pending)).toBe(true);
    expect(await queued(sent[0]!.clientId)).toBe(1);
    // One reply job waits per conversation (its singleton key): drop it, so a sixth would queue.
    await db.query(
      `DELETE FROM pgboss.job WHERE name = 'chat.reply' AND data->>'conversationId' IN
         (SELECT conversation_id::text FROM chat_message WHERE client_id = $1)`,
      [sent[0]!.clientId],
    );
    const sixth = await say(first, "¿Una más?");
    expect(sixth.pending).toBe(false);
    expect(await queued(sixth.clientId)).toBe(0);
    const chat = (
      await guest(ctx, "GET", `/api/v1/guest/chat?publicId=${published.publicId}`, {
        cookie: `${first.stay}; ${first.chat}`,
      })
    ).json() as GuestChat;
    expect(chat.messages.at(-1)).toMatchObject({
      author: "assistant",
      body: EXAMPLE_STAY_CHAT_LIMIT_TEXT.day.es,
    });
    expect(chat.conversation?.pending).toBe(false);

    // The stay's day: 5 counted already, 25 more from five devices, then the 31st gets the text.
    const left = EXAMPLE_STAY.chatMessagesPerStay - EXAMPLE_STAY.chatMessagesPerDevice;
    for (let device = 0; device < left / EXAMPLE_STAY.chatMessagesPerDevice; device += 1) {
      const next: Device = { stay: await exampleDevice() };
      for (let n = 0; n < EXAMPLE_STAY.chatMessagesPerDevice; n += 1) {
        expect((await say(next, `¿Dispositivo ${device}, pregunta ${n}?`)).pending).toBe(true);
      }
    }
    const late: Device = { stay: await exampleDevice() };
    const thirtyFirst = await say(late, "¿Llego tarde?");
    expect(thirtyFirst.pending).toBe(false);
    expect(await queued(thirtyFirst.clientId)).toBe(0);
    // No reply is counted: the API never writes usage, and no job reached the worker's model.
    const usage = await db.query(`SELECT 1 FROM chat_usage_daily WHERE property_id = $1`, [
      published.propertyId,
    ]);
    expect(usage.rows).toEqual([]);
  });

  it("answers past the month's 200 replies with its fixed text, and no pack or staff reply lifts it", async () => {
    // A custom cap from staff, a bought pack and replies given by staff: none passes the ceiling.
    await db.query(`UPDATE workspace SET ai_reply_monthly_limit = 1000 WHERE id = $1`, [
      team.workspaceId,
    ]);
    await db.query(
      `INSERT INTO ai_top_up (workspace_id, replies_granted, note)
       VALUES ($1, 100, 'Paquete de prueba'), ($1, 500, 'Respuestas de prueba dadas por Guidesk')`,
      [team.workspaceId],
    );
    // The month's replies at the ceiling, on today's Costa Rica day.
    await db.query(
      `INSERT INTO chat_usage_daily (workspace_id, property_id, day, replies)
       VALUES ($1, $2, (now() AT TIME ZONE 'America/Costa_Rica')::date, $3)`,
      [team.workspaceId, published.propertyId, EXAMPLE_STAY.repliesPerMonth],
    );
    try {
      const device: Device = { stay: await exampleDevice() };
      const asked = await say(device, "¿Hay parqueo?");
      expect(asked.pending).toBe(false);
      // No reply job, so no model call.
      expect(await queued(asked.clientId)).toBe(0);
      const chat = (
        await guest(ctx, "GET", `/api/v1/guest/chat?publicId=${published.publicId}`, {
          cookie: `${device.stay}; ${device.chat}`,
        })
      ).json() as GuestChat;
      // The month's text, though the stay's daily cap above is also reached.
      expect(chat.messages.at(-1)).toMatchObject({
        author: "assistant",
        body: EXAMPLE_STAY_CHAT_LIMIT_TEXT.month.es,
      });
      // Nothing counted, and no top-up spent.
      const usage = await db.query<{ replies: number }>(
        `SELECT coalesce(sum(replies), 0)::int AS replies FROM chat_usage_daily
          WHERE workspace_id = $1`,
        [team.workspaceId],
      );
      expect(usage.rows[0]!.replies).toBe(EXAMPLE_STAY.repliesPerMonth);
      const spent = await db.query<{ used: number }>(
        `SELECT coalesce(sum(replies_used), 0)::int AS used FROM ai_top_up WHERE workspace_id = $1`,
        [team.workspaceId],
      );
      expect(spent.rows[0]!.used).toBe(0);
    } finally {
      await db.query(`DELETE FROM chat_usage_daily WHERE workspace_id = $1`, [team.workspaceId]);
      await db.query(`DELETE FROM ai_top_up WHERE workspace_id = $1`, [team.workspaceId]);
      await db.query(`UPDATE workspace SET ai_reply_monthly_limit = NULL WHERE id = $1`, [
        team.workspaceId,
      ]);
    }
  });
});

describe("the example stay in the portal (design D5 §7)", () => {
  const owner = () => team.owner;
  const call = (method: "GET" | "POST" | "PATCH" | "PUT", path: string, payload?: object) =>
    wsApi(ctx, owner(), method, team.workspaceId, path, payload);

  it("can't be edited, hidden, cancelled, renamed or have its link or code changed", async () => {
    const refusals: [string, Promise<{ statusCode: number; json: () => unknown }>][] = [
      ["edit", call("PATCH", `/stays/${exampleId}`, { checkoutDate: "2030-01-01" })],
      ["hide", call("PATCH", `/stays/${exampleId}`, { status: "hidden" })],
      ["cancel", call("POST", `/stays/${exampleId}/cancel`)],
      ["guest", call("PUT", `/stays/${exampleId}/guest`, { guestName: "Otra Persona" })],
      ["remove name", call("POST", `/stays/${exampleId}/remove-guest-name`)],
      [
        "revoke",
        call("POST", `/properties/${published.propertyId}/share/stays/${exampleId}/link/revoke`),
      ],
    ];
    for (const [name, pending] of refusals) {
      const response = await pending;
      expect(response.statusCode, name).toBe(409);
      expect(response.json(), name).toMatchObject({ code: "example_stay" });
    }
    const { rows } = await db.query<{ status: string; guest_name: string | null; links: number }>(
      `SELECT status, guest_name,
              (SELECT count(*)::int FROM stay_link WHERE stay_id = s.id AND status = 'active') AS links
         FROM stay s WHERE id = $1`,
      [exampleId],
    );
    expect(rows[0]).toEqual({ status: "active", guest_name: null, links: 1 });
  });

  it("changes its link («Cambiar enlace»), and the old one stops working", async () => {
    const changed = await call(
      "POST",
      `/properties/${published.propertyId}/share/stays/${exampleId}/link/regenerate`,
    );
    expect(changed.statusCode, changed.body).toBe(200);
    const token = (changed.json() as { url: string }).url.split("/s/")[1]!;
    expect(token).not.toBe(exampleToken);
    expect((await exchange(ctx, token)).response.statusCode).toBe(200);
    const replaced = await exchange(ctx, exampleToken);
    expect(replaced.body.notice).not.toBeNull();
    expect(replaced.setCookie).toBeNull();
    exampleToken = token;
  });

  it("is marked on the stay sheet and the share list, without a device limit", async () => {
    const sheet = await call("GET", `/stays/${exampleId}`);
    expect(sheet.statusCode, sheet.body).toBe(200);
    const view = sheet.json() as StayOverview;
    expect(view.stay.publicExample).toBe(true);
    expect(view.link.status).toBe("active");
    const share = (
      await call("GET", `/properties/${published.propertyId}/share`)
    ).json() as ShareOverview;
    const listed = (share.stays ?? []).find((entry) => entry.stayId === exampleId)!;
    expect(listed).toMatchObject({ publicExample: true, link: { status: "active" } });
    const house = await call("GET", `/properties/${published.propertyId}/house`);
    expect(house.json()).toMatchObject({ publicExample: true });
  });

  it("leaves a normal stay as it was", async () => {
    const stayId = await addStay(ctx, team, published.propertyId, 80);
    const edited = await call("PATCH", `/stays/${stayId}`, { checkoutDate: "2030-01-01" });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json()).toMatchObject({ publicExample: false });
    expect((await call("POST", `/stays/${stayId}/cancel`)).statusCode).toBe(200);
  });
});
