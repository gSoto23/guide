import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RequestMethod } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuidePreview, PropertyDetail, PropertyLimits } from "@guidesk/contracts";
import { startIcalServer, type IcalServer } from "@guidesk/testing/ical-server";
import { systemQuery } from "./helpers.js";
import {
  READY_FACTS,
  seedTeam,
  wsApi,
  type Member,
  type TeamWorkspace,
} from "./property-helpers.js";
import { copyStayLink, publish } from "./guest-helpers.js";
import { enter, openAccessId, supportStaff } from "./support-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 046 part C, the route table (FR-C10, FR-C11, FR-C17, S1): exactly the 68 routes of the
 * spec's table are open to support, every other workspace route answers 404 and logs it, no open
 * route returns a planted guest name, booking reference, code, note, calendar address, chat line
 * or request note, and support never picks a plan or asks for AI work. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let ical: IcalServer;
const certificateDir = mkdtempSync(join(tmpdir(), "guidesk-ical-certs-"));
let team: TeamWorkspace;
let staff: Member;
let houseId = "";
const tag = `sr${Date.now().toString(36)}`;
const stamp = Date.now() % 100_000;

/** The spec's table, as METHOD and path under `/v1/workspaces/:workspaceId`. */
const OPEN_TO_SUPPORT = [
  "DELETE /properties/:propertyId/extras/:extraId",
  "DELETE /properties/:propertyId/guide/items/:itemId",
  "DELETE /properties/:propertyId/guide/sections/:sectionId",
  "DELETE /shared-blocks/items/:itemId",
  "GET /guide-limits",
  "GET /properties",
  "GET /properties/:propertyId",
  "GET /properties/:propertyId/calendar-feeds",
  "GET /properties/:propertyId/extras",
  "GET /properties/:propertyId/extras-contact",
  "GET /properties/:propertyId/guide",
  "GET /properties/:propertyId/guide/completeness",
  "GET /properties/:propertyId/guide/documents",
  "GET /properties/:propertyId/guide/locked-fields",
  "GET /properties/:propertyId/guide/media/:mediaId",
  "GET /properties/:propertyId/guide/preview",
  "GET /properties/:propertyId/guide/publish-check",
  "GET /properties/:propertyId/guide/versions",
  "GET /properties/:propertyId/guide/versions/:number",
  "GET /properties/:propertyId/house",
  "GET /properties/:propertyId/listing-content",
  "GET /properties/address-check",
  "GET /properties/limits",
  "GET /shared-blocks",
  "GET /shared-blocks/:blockId",
  "GET /shared-blocks/:blockId/properties",
  "GET /time-zones",
  "GET /time-zones/suggest",
  "PATCH /calendar-feeds/:feedId",
  "PATCH /properties/:propertyId",
  "PATCH /properties/:propertyId/guide/items/:itemId",
  "PATCH /properties/:propertyId/guide/locked-fields/:fieldId",
  "PATCH /properties/:propertyId/guide/sections/:sectionId",
  "PATCH /shared-blocks/:blockId",
  "PATCH /shared-blocks/items/:itemId",
  "POST /properties",
  "POST /properties/:propertyId/calendar-feeds",
  "POST /properties/:propertyId/calendar-feeds/refresh",
  "POST /properties/:propertyId/extras",
  "POST /properties/:propertyId/extras/:extraId/copy",
  "POST /properties/:propertyId/guide/items/:itemId/approve",
  "POST /properties/:propertyId/guide/items/:itemId/move-to-locked-field",
  "POST /properties/:propertyId/guide/items/:itemId/translations/:language",
  "POST /properties/:propertyId/guide/locked-fields",
  "POST /properties/:propertyId/guide/media",
  "POST /properties/:propertyId/guide/media/:mediaId/complete",
  "POST /properties/:propertyId/guide/publish",
  "POST /properties/:propertyId/guide/sections",
  "POST /properties/:propertyId/guide/sections/:sectionId/approve",
  "POST /properties/:propertyId/guide/sections/:sectionId/items",
  "POST /properties/:propertyId/guide/sections/:sectionId/share",
  "POST /properties/:propertyId/guide/shared-blocks/:blockId/override",
  "POST /properties/:propertyId/guide/versions/:number/restore",
  "POST /properties/:propertyId/listing-content/:kind/approve",
  "POST /shared-blocks",
  "POST /shared-blocks/:blockId/items",
  "POST /shared-blocks/:blockId/publish",
  "POST /shared-blocks/items/:itemId/approve",
  "PUT /properties/:propertyId/cover",
  "PUT /properties/:propertyId/extras-contact",
  "PUT /properties/:propertyId/extras/:extraId",
  "PUT /properties/:propertyId/extras/order",
  "PUT /properties/:propertyId/guide/sections/:sectionId/items/order",
  "PUT /properties/:propertyId/guide/sections/order",
  "PUT /properties/:propertyId/guide/topics/:topicId",
  "PUT /properties/:propertyId/house",
  "PUT /properties/:propertyId/listing-content/:kind",
  "PUT /shared-blocks/:blockId/properties",
];

const WORKSPACE_PREFIX = "/v1/workspaces/:workspaceId";

interface WorkspaceRoute {
  method: string;
  path: string;
  /** Undefined when the route has no @WorkspaceAction at all. */
  support: boolean | undefined;
}

/** Every route under the workspace prefix, read from Nest's own metadata. */
function workspaceRoutes(): WorkspaceRoute[] {
  const routes: WorkspaceRoute[] = [];
  for (const module of ctx.app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const type = wrapper.metatype as (abstract new (...args: never[]) => unknown) | null;
      if (!type) continue;
      const base = String(Reflect.getMetadata("path", type) ?? "");
      const prototype = type.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[name];
        if (name === "constructor" || typeof handler !== "function") continue;
        const method = Reflect.getMetadata("method", handler) as RequestMethod | undefined;
        if (method === undefined) continue;
        for (const path of [Reflect.getMetadata("path", handler) as string | string[]].flat()) {
          const full = `/${[base, path].filter((part) => part && part !== "/").join("/")}`;
          if (!full.startsWith(`${WORKSPACE_PREFIX}/`)) continue;
          routes.push({
            method: RequestMethod[method],
            path: full.slice(WORKSPACE_PREFIX.length),
            support: Reflect.getMetadata("guidesk:support", handler) as boolean | undefined,
          });
        }
      }
    }
  }
  return routes;
}

/** A route's path with every parameter filled; ids are fresh, so nothing is found. */
function filled(path: string): string {
  return path
    .replace(":language", "en")
    .replace(":number", "1")
    .replace(":kind", "description")
    .replace(/:[A-Za-z]+/g, () => randomUUID());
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
    name: `Casa Almendro ${tag}`,
  });
  expect(created.statusCode, created.body).toBe(201);
  houseId = created.json<PropertyDetail>().id;
  staff = await supportStaff(ctx, db);
  await enter(ctx, db, staff, team.workspaceId, "Revisar la casa nueva");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
  await ical.close();
  rmSync(certificateDir, { recursive: true, force: true });
});

describe("the route table (FR-C11)", () => {
  it("marks exactly the spec's 68 routes, and every workspace route has a mark", () => {
    const routes = workspaceRoutes();
    expect(routes.filter((route) => route.support === undefined)).toEqual([]);
    const open = routes
      .filter((route) => route.support === true)
      .map((route) => `${route.method} ${route.path}`)
      .sort();
    expect(open).toEqual([...OPEN_TO_SUPPORT].sort());
    expect(open).toHaveLength(68);
  });

  it("answers 404 to a staff member without an open access on every workspace route, open or not", async () => {
    const routes = workspaceRoutes();
    expect(routes.length).toBeGreaterThan(150);
    const outsider = await supportStaff(ctx, db);
    expect(await openAccessId(db, outsider.userId)).toBeNull();
    for (const route of routes) {
      const name = `${route.method} ${route.path}`;
      const response = await wsApi(
        ctx,
        outsider,
        route.method as "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
        team.workspaceId,
        filled(route.path),
      );
      expect(response.statusCode, name).toBe(404);
      expect(response.json(), name).toMatchObject({ code: "support_access_closed" });
    }
    // Nothing was opened or written along the way.
    expect(await openAccessId(db, outsider.userId)).toBeNull();
  });

  it("answers 404 to support on every other workspace route, and logs each one", async () => {
    const closed = workspaceRoutes().filter((route) => route.support === false);
    expect(closed.length).toBeGreaterThan(90);
    const accessId = await openAccessId(db, staff.userId);
    const before = await db.query<{ count: string }>(
      `SELECT count(*) FROM security_event
        WHERE type = 'access.support_denied' AND metadata ->> 'supportAccessId' = $1`,
      [accessId],
    );
    for (const route of closed) {
      const response = await wsApi(
        ctx,
        staff,
        route.method as "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
        team.workspaceId,
        filled(route.path),
      );
      expect(response.statusCode, `${route.method} ${route.path}`).toBe(404);
      expect(response.json(), `${route.method} ${route.path}`).toMatchObject({ code: "not_found" });
    }
    const after = await db.query<{ count: string }>(
      `SELECT count(*) FROM security_event
        WHERE type = 'access.support_denied' AND metadata ->> 'supportAccessId' = $1`,
      [accessId],
    );
    expect(Number(after.rows[0]!.count) - Number(before.rows[0]!.count)).toBe(closed.length);
  });
});

describe("planted values never reach support (S1)", () => {
  const GATE = String(540_000 + stamp);
  const WIFI = ["Mango", "Dulce", String(stamp)].join("");
  const GUEST = `Huésped Planta ${tag}`;
  const BOOKING = `HMPLANT${stamp}`;
  const CHAT = `Pregunta planta del huésped ${tag}`;
  const REQUEST_NOTE = `Nota planta del pedido ${tag}`;
  const NOTE = `Portón ${GATE} y luego la casa ${tag}`;
  const FEED = `plant-${tag}`;
  /** The planted stay's link token, set once the owner copies the link. */
  let token = "";

  /** The owner saves the house; `password` is the Wi-Fi password part of the body. */
  async function ownerSavesHouse(password: { value?: string; public: boolean }) {
    const data = (
      await wsApi(ctx, team.owner, "GET", team.workspaceId, `/properties/${houseId}/house`)
    ).json<{ version: string; address: Record<string, unknown>; pin: unknown }>();
    const saved = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      `/properties/${houseId}/house`,
      {
        version: data.version,
        checkInTime: "15:00",
        checkoutTime: "11:00",
        accessMethod: "gate",
        gateCode: GATE,
        wifi: { network: "CasaAlmendro", password },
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

  /** Every open GET as support, the preview in its three views; none carries a planted value. */
  async function sweepOpenReads(values: string[]) {
    const reads = OPEN_TO_SUPPORT.filter((route) => route.startsWith("GET "))
      .map((route) => route.slice(4).replace(":propertyId", houseId))
      .flatMap((path) =>
        path.endsWith("/guide/preview")
          ? ["stay", "property", "outside"].map((view) => `${path}?view=${view}`)
          : [path],
      )
      .map(filled);
    expect(reads.length).toBeGreaterThan(25);
    for (const path of reads) {
      const response = await wsApi(ctx, staff, "GET", team.workspaceId, path);
      expect(response.statusCode, `${path} ${response.body}`).toBeLessThan(500);
      for (const value of values) {
        expect(response.body.includes(value), `${path} carried a planted value`).toBe(false);
      }
    }
  }

  beforeAll(async () => {
    await ownerSavesHouse({ value: WIFI, public: false });
    ical.setFeed(FEED, [
      { uid: `p-1-${tag}@fixture.test`, start: "2031-01-10", end: "2031-01-12" },
    ]);
    const feed = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${houseId}/calendar-feeds`,
      {
        url: ical.url(FEED),
        channel: "airbnb",
      },
    );
    expect(feed.statusCode, feed.body).toBe(201);
    const { rows: stays } = await db.query<{ id: string }>(
      `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel,
         guest_name, booking_reference, status)
       VALUES ($1, $2, 'manual', current_date + 3, current_date + 6, 'Direct', $3, $4, 'active')
       RETURNING id`,
      [team.workspaceId, houseId, GUEST, BOOKING],
    );
    const { rows: talks } = await db.query<{ id: string }>(
      `INSERT INTO conversation (workspace_id, property_id, stay_id, cookie_hash, language)
       VALUES ($1, $2, $3, $4, 'es') RETURNING id`,
      [team.workspaceId, houseId, stays[0]!.id, "a".repeat(64)],
    );
    await db.query(
      `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body)
       VALUES ($1, $2, 1, 'guest', $3)`,
      [team.workspaceId, talks[0]!.id, CHAT],
    );
    const { rows: extras } = await db.query<{ id: string }>(
      `INSERT INTO extra (workspace_id, property_id, name, source_language, price, currency, position)
       VALUES ($1, $2, '{"es": "Desayuno"}', 'es', 12, 'USD', 0) RETURNING id`,
      [team.workspaceId, houseId],
    );
    await db.query(
      `INSERT INTO service_request (workspace_id, property_id, stay_id, extra_id, extra_name,
         source_language, price, currency, status, expires_at, note)
       VALUES ($1, $2, $3, $4, '{"es": "Desayuno"}', 'es', 12, 'USD', 'waiting',
         now() + interval '1 day', $5)`,
      [team.workspaceId, houseId, stays[0]!.id, extras[0]!.id, REQUEST_NOTE],
    );
    // The planted stay gets a link, as the owner's «Copiar enlace» does (stay links need a
    // published guide).
    await publish(ctx, team, houseId);
    token = (await copyStayLink(ctx, team, houseId, stays[0]!.id)).token;
    expect(token.length).toBeGreaterThan(20);
  });

  it("is in none of the open reads", async () => {
    await sweepOpenReads([GATE, WIFI, GUEST, BOOKING, CHAT, REQUEST_NOTE, NOTE, FEED, token]);
    // The owner still reads them, so the plants are real.
    const owner = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${houseId}/house`,
    );
    expect(owner.body).toContain(NOTE);
  });

  it("nor once the host shares the Wi-Fi password, stored in clear", async () => {
    await ownerSavesHouse({ public: true });
    const { rows } = await db.query<{ public_value: string | null }>(
      `SELECT public_value FROM restricted_value WHERE property_id = $1 AND kind = 'wifi_password'`,
      [houseId],
    );
    // The one code kept in clear, in a row support's database rules let it read.
    expect(rows[0]!.public_value).toBe(WIFI);
    await sweepOpenReads([GATE, WIFI, GUEST, BOOKING, CHAT, REQUEST_NOTE, NOTE, FEED, token]);
    const owner = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${houseId}/guide/preview?view=stay`,
    );
    expect(owner.json<GuidePreview>().guide.wifi.password).toBe(WIFI);
  });
});

describe("support picks no plan and asks for no AI work (FR-C17, Q5)", () => {
  it("creates a house on the account's own plan, never one it sends, never from listing text", async () => {
    const withPlan = await wsApi(ctx, staff, "POST", team.workspaceId, "/properties", {
      ...READY_FACTS,
      name: `Casa Plan ${tag}`,
      plan: "pro",
    });
    expect(withPlan.statusCode, withPlan.body).toBe(403);
    const fromListing = await wsApi(ctx, staff, "POST", team.workspaceId, "/properties", {
      ...READY_FACTS,
      name: `Casa Anuncio ${tag}`,
      source: "listing_text",
    });
    expect([403, 422]).toContain(fromListing.statusCode);
    const plain = await wsApi(ctx, staff, "POST", team.workspaceId, "/properties", {
      ...READY_FACTS,
      name: `Casa Soporte ${tag}`,
    });
    expect(plain.statusCode, plain.body).toBe(201);
    const { rows } = await db.query<{ plan: string; created_by: string }>(
      `SELECT plan, created_by FROM property WHERE id = $1`,
      [plain.json<PropertyDetail>().id],
    );
    expect(rows[0]!.plan).toBe("free");
    const { rows: written } = await db.query(
      `SELECT 1 FROM admin_action WHERE action = 'support.changed' AND target_kind = 'property'
          AND target_id = $1`,
      [plain.json<PropertyDetail>().id],
    );
    expect(written).toHaveLength(1);
  });

  it("shows support the plan and price the next house gets, and the host nothing new", async () => {
    const next = async (member: Member) =>
      (
        await wsApi(ctx, member, "GET", team.workspaceId, "/properties/limits")
      ).json<PropertyLimits>();
    expect((await next(team.owner)).nextHouse).toBeUndefined();
    // Two Free houses are in use (the setup's and the one support added): no room without a plan.
    expect((await next(staff)).nextHouse).toBeNull();
    await db.query(
      `UPDATE workspace SET extra_property_plan = 'pro', pro_price_cents = 700 WHERE id = $1`,
      [team.workspaceId],
    );
    try {
      expect((await next(staff)).nextHouse).toEqual({ plan: "pro", priceCents: 700 });
    } finally {
      await db.query(
        `UPDATE workspace SET extra_property_plan = NULL, pro_price_cents = NULL WHERE id = $1`,
        [team.workspaceId],
      );
    }
  });

  it("refuses «Volver a traducir» and leaves the other translation actions", async () => {
    const path = `/properties/${houseId}/guide/items/${randomUUID()}/translations/en`;
    const again = await wsApi(ctx, staff, "POST", team.workspaceId, path, {
      revision: 0,
      action: "translate_again",
    });
    expect(again.statusCode).toBe(403);
    const keep = await wsApi(ctx, staff, "POST", team.workspaceId, path, {
      revision: 0,
      action: "keep",
    });
    expect(keep.statusCode).toBe(404);
  });
});
