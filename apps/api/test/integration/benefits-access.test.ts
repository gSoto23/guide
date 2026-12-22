import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertNetworkImage } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, wsApi, type Member, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 028 SC-007 (T056, contracts/api.md «Authorization matrix»): every Benefits endpoint for
 * each caller. The property link carries no stay session: a guest without a cookie is 401 and a
 * guest cookie that is not this guide's working stay link is 403. Host and staff cookies never
 * open guest stay data, and workspace routes treat staff like any non-member (404).
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let staff: Member;
let house: PublishedGuide;
let otherHouse: PublishedGuide;
let stayId: string;
let businessId: string;
let imageId: string;
/** This guide's stay-link session. */
let stayCookie: string;
/** A working stay link of another guide: not this guide's stay. */
let foreignCookie: string;

type Caller = { name: string; cookie: string | null };
let callers: {
  signedOut: Caller;
  propertyLink: Caller;
  stayLink: Caller;
  agent: Caller;
  owner: Caller;
  admin: Caller;
  otherWorkspace: Caller;
  staff: Caller;
};

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "benefits-access");
  other = await seedTeam(ctx, db, "benefits-access-other");
  for (const id of [team.workspaceId, other.workspaceId]) {
    await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [id]);
  }
  const s = await staffAccount(ctx, db, { passkey: true });
  staff = { email: s.email, cookie: s.cookie, userId: s.userId };
  // Honduras, a country no other test file uses (the files share one database); Tegucigalpa keeps
  // Costa Rica's time, so the test's dates are the houses'.
  const pin = { latitude: 14.07, longitude: -87.19 };
  const place = { country: "HN", timeZone: "America/Tegucigalpa", pin };
  businessId = await insertBusiness(db, { name: "Baleadas Prueba", country: "HN", ...pin });
  imageId = await insertNetworkImage(db, businessId, 0);
  house = await publishedGuide(ctx, team, { name: "Casa Tegucigalpa", place });
  otherHouse = await publishedGuide(ctx, other, { name: "Casa Otra", place });
  stayId = await addStay(ctx, team, house.propertyId, 0);
  stayCookie = (
    await exchange(ctx, (await copyStayLink(ctx, team, house.propertyId, stayId)).token)
  ).cookie!;
  const otherStay = await addStay(ctx, other, otherHouse.propertyId, 0);
  foreignCookie = (
    await exchange(ctx, (await copyStayLink(ctx, other, otherHouse.propertyId, otherStay)).token)
  ).cookie!;
  callers = {
    signedOut: { name: "signed out", cookie: null },
    propertyLink: { name: "property link", cookie: foreignCookie },
    stayLink: { name: "stay link", cookie: stayCookie },
    agent: { name: "host agent", cookie: team.agent.cookie },
    owner: { name: "host owner", cookie: team.owner.cookie },
    admin: { name: "host admin", cookie: team.admin.cookie },
    otherWorkspace: { name: "other workspace", cookie: other.owner.cookie },
    staff: { name: "staff", cookie: staff.cookie },
  };
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const asGuest = (caller: Caller, method: "GET" | "POST", url: string, payload?: object) =>
  guest(ctx, method, url, {
    ...(caller.cookie ? { cookie: caller.cookie } : {}),
    ...(payload ? { payload } : {}),
  });

const asHost = (caller: Caller, method: "GET" | "PUT", path: string, payload?: object) =>
  caller.cookie
    ? wsApi(
        ctx,
        { email: caller.name, cookie: caller.cookie, userId: "" },
        method,
        team.workspaceId,
        path,
        payload,
      )
    : ctx.fastify.inject({ method, url: `/api/v1/workspaces/${team.workspaceId}${path}` });

describe("guide Benefits routes (spec 040 FR-H05: this house's stay session only)", () => {
  it("serves the list and a business to the stay link only, and a network photo to everyone", async () => {
    for (const [key, caller] of Object.entries(callers)) {
      const status = key === "stayLink" ? 200 : 404;
      const list = await asGuest(caller, "GET", `/api/v1/guest/guides/${house.publicId}/benefits`);
      expect(list.statusCode, caller.name).toBe(status);
      const business = await asGuest(
        caller,
        "GET",
        `/api/v1/guest/guides/${house.publicId}/benefits/businesses/${businessId}`,
      );
      expect(business.statusCode, caller.name).toBe(status);
      const photo = await asGuest(caller, "GET", `/api/v1/guest/media/network/${imageId}/small`);
      expect(photo.statusCode, caller.name).toBe(302);
      // The list and a business never carry the stay's points or reports (SC-005).
      expect(`${list.body}${business.body}`).not.toMatch(/balance|canReport|entries/);
    }
  });
});

describe("guest stay routes (stay link only)", () => {
  const expected: Record<keyof typeof callers, number> = {
    signedOut: 401,
    propertyLink: 403,
    stayLink: 200,
    agent: 401,
    owner: 401,
    admin: 401,
    otherWorkspace: 401,
    staff: 401,
  };

  it("opens benefits/me for this guide's stay link only", async () => {
    for (const [key, caller] of Object.entries(callers)) {
      const response = await asGuest(
        caller,
        "GET",
        `/api/v1/guest/benefits/me?publicId=${house.publicId}`,
      );
      expect(response.statusCode, caller.name).toBe(expected[key as keyof typeof callers]);
    }
  });

  it("takes a missing-purchase report from this guide's stay link only", async () => {
    for (const [key, caller] of Object.entries(callers)) {
      const response = await asGuest(caller, "POST", "/api/v1/guest/benefits/missing-purchases", {
        publicId: house.publicId,
        businessId,
        purchaseDate: crDate(0),
        approxAmountCrc: 5000,
      });
      const status = expected[key as keyof typeof callers];
      expect(response.statusCode, caller.name).toBe(status === 200 ? 201 : status);
    }
  });
});

describe("host routes", () => {
  it("shows the stay page with its code to members only", async () => {
    const expected = {
      signedOut: 401,
      agent: 200,
      owner: 200,
      admin: 200,
      otherWorkspace: 404,
      staff: 404,
    };
    for (const [key, status] of Object.entries(expected)) {
      const caller = callers[key as keyof typeof callers];
      const response = await asHost(caller, "GET", `/stays/${stayId}`);
      expect(response.statusCode, caller.name).toBe(status);
    }
  });

  it("lets owners and admins extend the code, and nobody else", async () => {
    const expected = {
      signedOut: 401,
      agent: 403,
      owner: 200,
      admin: 200,
      otherWorkspace: 404,
      staff: 404,
    };
    for (const [key, status] of Object.entries(expected)) {
      const caller = callers[key as keyof typeof callers];
      const response = await asHost(caller, "PUT", `/stays/${stayId}/benefit-code`, {
        extendedUntil: crDate(5),
      });
      expect(response.statusCode, caller.name).toBe(status);
    }
  });

  it("shows the property's Benefits card to members only", async () => {
    const expected = {
      signedOut: 401,
      agent: 200,
      owner: 200,
      admin: 200,
      otherWorkspace: 404,
      staff: 404,
    };
    for (const [key, status] of Object.entries(expected)) {
      const caller = callers[key as keyof typeof callers];
      const response = await asHost(caller, "GET", `/properties/${house.propertyId}/benefits`);
      expect(response.statusCode, caller.name).toBe(status);
    }
  });
});
