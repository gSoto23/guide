import { afterAll, beforeAll, describe, expect, inject, it, type MockInstance, vi } from "vitest";
import type { MapLinkResult } from "@guidesk/contracts";
import { LinkResolver } from "../../src/maps/link-resolver.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api } from "./invitation-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Pegar enlace» (spec 026 US2, T038, FR-021, research R9): the formats read, short links through
 * one redirect by an injected resolver, refusals with no request, and 30 a minute per member.
 * The resolver is stubbed: these tests never reach the network.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let cookie: string;
let resolve: MockInstance<LinkResolver["resolve"]>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  cookie = await signIn(ctx, uniqueEmail("maps"));
  resolve = vi.spyOn(ctx.app.get(LinkResolver), "resolve");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const read = (text: string, as = cookie) => api(ctx, "POST", "/api/v1/maps/link", as, { text });

describe("POST /maps/link", () => {
  it("reads coordinates, Google pins, queries and centers, and Waze links (R9)", async () => {
    const cases: [string, MapLinkResult][] = [
      ["9.9333, -84.0833", { latitude: 9.9333, longitude: -84.0833, source: "coordinates" }],
      ["9.9333 -84.0833", { latitude: 9.9333, longitude: -84.0833, source: "coordinates" }],
      [
        "https://www.google.com/maps/place/Playa/@9.88,-85.53,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d9.8712!4d-85.5501",
        { latitude: 9.8712, longitude: -85.5501, source: "google" },
      ],
      [
        "https://www.google.com/maps/search/?api=1&query=9.87%2C-85.55",
        { latitude: 9.87, longitude: -85.55, source: "google" },
      ],
      [
        "https://maps.google.com/?q=10.1,-84.2",
        { latitude: 10.1, longitude: -84.2, source: "google" },
      ],
      [
        "https://www.google.com/maps/@9.9,-84.1,14z",
        { latitude: 9.9, longitude: -84.1, source: "google" },
      ],
      [
        "https://waze.com/ul?ll=9.93%2C-84.08&navigate=yes",
        { latitude: 9.93, longitude: -84.08, source: "waze" },
      ],
      [
        "https://www.waze.com/live-map/directions?latlng=9.93,-84.08",
        { latitude: 9.93, longitude: -84.08, source: "waze" },
      ],
    ];
    for (const [text, expected] of cases) {
      const response = await read(text);
      expect(response.statusCode, text).toBe(200);
      expect(response.json()).toEqual(expected);
    }
    expect(resolve).not.toHaveBeenCalled();
  });

  it("resolves a short link through the resolver and reads its target", async () => {
    resolve.mockResolvedValueOnce(
      "https://www.google.com/maps/place/Casa/data=!4m2!3m1!1s0x0!8m2!3d9.95!4d-84.11",
    );
    const response = await read("https://maps.app.goo.gl/AbCdEf123");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ latitude: 9.95, longitude: -84.11, source: "google" });
    expect(resolve).toHaveBeenCalledWith("https://maps.app.goo.gl/AbCdEf123");
  });

  it("answers link_not_understood for other targets, unknown hosts and http, with no request", async () => {
    resolve.mockClear();
    resolve.mockResolvedValueOnce("https://example.com/somewhere");
    const other = await read("https://goo.gl/maps/xyz");
    expect(other.statusCode).toBe(422);
    expect(other.json()).toMatchObject({ code: "link_not_understood" });
    expect(resolve).toHaveBeenCalledTimes(1);
    resolve.mockClear();
    for (const text of [
      "https://evil.example/maps?q=9.9,-84.1",
      "http://www.google.com/maps/@9.9,-84.1,14z",
      "https://goo.gl/notmaps/xyz",
      "https://maps.app.goo.gl.evil.example/x",
      "http://169.254.169.254/latest/meta-data",
      "https://10.0.0.1/maps/@9.9,-84.1",
      "Casa Colibrí, Sámara",
      "0, 0",
      // Audit S1: a malformed escape is a 422, not a 500.
      "https://www.google.com/maps/place/Casa%E0%A4%A/@9.9,-84.1,14z",
    ]) {
      const response = await read(text);
      expect(response.statusCode, text).toBe(422);
      expect(response.json()).toMatchObject({ code: "link_not_understood" });
    }
    expect(resolve).not.toHaveBeenCalled();
  });

  it("answers link_without_point for a Google link that names a place but no point, with one request at most (spec 044 FR-B05)", async () => {
    resolve.mockClear();
    for (const target of [
      "https://www.google.com/maps/place/Casa+Brisa/data=!4m2!3m1!1s0x8f9e:0x1a2b",
      "https://maps.google.com/?q=Casa+Brisa&ftid=0x8f9e:0x1a2b",
    ]) {
      resolve.mockResolvedValueOnce(target);
      const shared = await read("https://maps.app.goo.gl/PlaceOnly1");
      expect(shared.statusCode, target).toBe(422);
      expect(shared.json()).toMatchObject({ code: "link_without_point" });
    }
    // One manual redirect per paste, never a second one.
    expect(resolve).toHaveBeenCalledTimes(2);
    resolve.mockClear();
    const direct = await read("https://www.google.com/maps/place/Casa+Brisa");
    expect(direct.statusCode).toBe(422);
    expect(direct.json()).toMatchObject({ code: "link_without_point" });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("needs a signed-in member", async () => {
    const response = await read("9.9, -84.1", "");
    expect(response.statusCode).toBe(401);
  });

  it("allows 30 a minute per member", async () => {
    const member = await signIn(ctx, uniqueEmail("maps-limit"));
    const statuses: number[] = [];
    for (let index = 0; index < 31; index += 1) {
      statuses.push((await read("9.9, -84.1", member)).statusCode);
    }
    expect(statuses.slice(0, 30).every((status) => status === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});
