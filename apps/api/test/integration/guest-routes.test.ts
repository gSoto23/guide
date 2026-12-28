import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ModulesContainer } from "@nestjs/core";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import { createTestApp } from "./test-app.js";

/**
 * Spec 044 FR-D01 (follow-up 1 after #155): every guest route and the gate it takes, read from the
 * router itself, so a route added without a line here fails. ADR-0017: a route that names no gate
 * takes the stay window (`access`); the Benefits routes take `benefitsAccess`; a route that reads
 * the ungated device (`ungatedDevice`) checks its own window. `stay-windows.test.ts` checks each
 * gate at five points of a stay.
 */
type Gate =
  /** The stay window: 00:00 on check-in day to 2 hours after checkout (`access`). */
  | "stay window"
  /** From the booking to the end of the 30th day after checkout (`benefitsAccess`). */
  | "Benefits window"
  /** `ungatedDevice`, then the route's own check of the stay window. */
  | "own check of the stay window"
  /** The guide: the stay view, else the Benefits view, else the house view. */
  | "stay window, else Benefits, else the house"
  /** Public for the cover and emergency photos, the stay window for the rest. */
  | "public cover and emergency, else stay window"
  /** Opens a session from a secret: the stay link's token or the booking's code. */
  | "opens a session inside the Benefits window"
  /** The TV's own link, pairing and ticket (spec 041 Part I). */
  | "TV link"
  /** Reads what a session may do, nothing of the guide. */
  | "session state only"
  /** No guest data: a count, or the network's business photos. */
  | "no guest data";

const GATES: Record<string, Gate> = {
  "GET /api/v1/guest/guides/:publicId": "stay window, else Benefits, else the house",
  "GET /api/v1/guest/guides/:publicId/extras": "stay window",
  "GET /api/v1/guest/extras/requests": "own check of the stay window",
  "POST /api/v1/guest/extras/requests": "own check of the stay window",
  "POST /api/v1/guest/extras/requests/:requestId/cancel": "own check of the stay window",
  "GET /api/v1/guest/media/:publicId/:mediaId/:variant":
    "public cover and emergency, else stay window",
  "POST /api/v1/guest/stay-sessions": "opens a session inside the Benefits window",
  "POST /api/v1/guest/stay-sessions/reservation": "opens a session inside the Benefits window",
  "GET /api/v1/guest/session": "session state only",
  "POST /api/v1/guest/reveals": "own check of the stay window",
  "POST /api/v1/guest/share-link": "Benefits window",
  "POST /api/v1/guest/verify": "own check of the stay window",
  "POST /api/v1/guest/opens": "no guest data",
  "GET /api/v1/guest/guides/:publicId/benefits": "Benefits window",
  "GET /api/v1/guest/guides/:publicId/benefits/businesses/:businessId": "Benefits window",
  "GET /api/v1/guest/media/network/:imageId/:variant": "no guest data",
  "GET /api/v1/guest/benefits/me": "Benefits window",
  "POST /api/v1/guest/benefits/missing-purchases": "Benefits window",
  "GET /api/v1/guest/bookings": "Benefits window",
  "POST /api/v1/guest/bookings": "Benefits window",
  "POST /api/v1/guest/bookings/:bookingId/:action": "Benefits window",
  "GET /api/v1/guest/chat": "stay window",
  "POST /api/v1/guest/chat/messages": "stay window",
  "POST /api/v1/guest/tv/view": "TV link",
  "POST /api/v1/guest/tv/pair": "TV link",
  "POST /api/v1/guest/tv/image": "TV link",
  "POST /api/v1/guest/tv-tickets": "TV link",
};

let ctx: Awaited<ReturnType<typeof createTestApp>>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
});

afterAll(async () => {
  await ctx.app.close();
});

/** Every route the router has under `v1/guest`, as «METHOD /api/path». */
function guestRoutes(): string[] {
  const routes: string[] = [];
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
        const full = `/api/${[base, path].filter((part) => part && part !== "/").join("/")}`;
        routes.push(`${RequestMethod[method]} ${full}`);
      }
    }
  }
  return routes.sort();
}

describe("guest routes and their gates (spec 044 FR-D01, ADR-0017)", () => {
  it("names a gate for every guest route, and no route that is gone", () => {
    expect(guestRoutes()).toEqual(Object.keys(GATES).sort());
  });
});
