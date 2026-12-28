import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuestBenefitsMe, GuestGuide, GuestSession } from "@guidesk/contracts";
import { insertBusiness, liveCode } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  addItem,
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  publish,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * ADR-0017 (founder 2026-12-27): one stay link, two windows, enforced per route in the API. The
 * guide and every locked field follow the stay window (00:00 on check-in day to 2 hours after
 * checkout); Benefits (the code, points, missing-purchase reports and bookings at businesses) work
 * from the booking to the end of the day 30 days after checkout. A revoked link and a cancelled
 * stay close both at once. Every route is checked at five points: before arrival, during the stay,
 * after the stay window, the 30th day after checkout and the 31st.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let businessId: string;
let otherCountryBusiness: string;
/** A step photo in the published arrival block: guests see it with the guide, not on the house link. */
let stepPhoto: string;

/**
 * Canada, a country no other test file uses (the files share one database); Regina keeps UTC−6 all
 * year, as `crDate` does, so the test's dates are the house's.
 */
const PIN = { latitude: 50.45, longitude: -104.61 };
const PLACE = { country: "CA", timeZone: "America/Regina", pin: PIN };

type Point = "before" | "during" | "afterWindow" | "day30" | "day31";
type Variant = "working" | "revoked" | "cancelled";

/** Check-in and checkout, in days from today, for each point. */
const DATES: Record<Point, [number, number]> = {
  before: [5, 8],
  during: [-1, 2],
  // Checkout yesterday: well past checkout plus 2 hours, whatever the house's checkout time.
  afterWindow: [-4, -1],
  day30: [-33, -30],
  day31: [-34, -31],
};
const GUIDE_OPEN: Point[] = ["before", "during"];
const BENEFITS_OPEN: Point[] = ["before", "during", "afterWindow", "day30"];
const POINTS = Object.keys(DATES) as Point[];
const VARIANTS: Variant[] = ["working", "revoked", "cancelled"];

interface Scenario {
  stayId: string;
  token: string;
  cookie: string;
}
const scenarios = new Map<string, Scenario>();
const keyOf = (point: Point, variant: Variant) => `${point}:${variant}`;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "stay-windows");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  businessId = await insertBusiness(db, { name: "Café Prueba Regina", country: "CA", ...PIN });
  otherCountryBusiness = await insertBusiness(db, {
    name: "Fonda Prueba",
    country: "GY",
    latitude: 6.8,
    longitude: -58.16,
  });
  house = await publishedGuide(ctx, team, { name: "Casa Regina", place: PLACE });
  const { rows } = await db.query<{ id: string }>(
    `WITH prefix AS (SELECT 'media/' || $1::text || '/' || gen_random_uuid() || '/' AS p)
     INSERT INTO media_object (workspace_id, kind, status, object_prefix, bytes, variants)
     SELECT $1::uuid, 'image', 'ready', p, 1000,
            jsonb_build_object('large', jsonb_build_object('key', p || 'large.webp'),
                               'small', jsonb_build_object('key', p || 'small.webp'))
     FROM prefix RETURNING id`,
    [team.workspaceId],
  );
  stepPhoto = rows[0]!.id;
  await addItem(ctx, team, house.propertyId, "arrival", {
    kind: "step",
    language: "es",
    mediaId: stepPhoto,
    doc: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Paso" }] }],
    },
  });
  await publish(ctx, team, house.propertyId);
  // Each stay starts upcoming, so its link opens a session; then its dates move to the point.
  let offset = 40;
  for (const point of POINTS) {
    for (const variant of VARIANTS) {
      const stayId = await addStay(ctx, team, house.propertyId, offset, 3);
      offset += 5;
      const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
      const opened = await exchange(ctx, token);
      expect(opened.cookie, keyOf(point, variant)).toBeTruthy();
      const [checkIn, checkout] = DATES[point];
      await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
        crDate(checkIn),
        crDate(checkout),
        stayId,
      ]);
      if (variant === "revoked") {
        await db.query(
          `UPDATE stay_link SET status = 'revoked', ended_at = now() WHERE stay_id = $1`,
          [stayId],
        );
      }
      if (variant === "cancelled") {
        await db.query(`UPDATE stay SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [
          stayId,
        ]);
      }
      scenarios.set(keyOf(point, variant), { stayId, token, cookie: opened.cookie! });
    }
  }
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const get = (url: string, cookie?: string) => guest(ctx, "GET", url, cookie ? { cookie } : {});
const post = (url: string, payload: object, cookie?: string) =>
  guest(ctx, "POST", url, { payload, ...(cookie ? { cookie } : {}) });

const guideGateOpen = (point: Point, variant: Variant) =>
  variant === "working" && GUIDE_OPEN.includes(point);
const benefitsGateOpen = (point: Point, variant: Variant) =>
  variant === "working" && BENEFITS_OPEN.includes(point);

describe.each(VARIANTS)("a %s stay link", (variant) => {
  describe.each(POINTS)("at %s", (point) => {
    const scenario = () => scenarios.get(keyOf(point, variant))!;
    const guideOpen = () => guideGateOpen(point, variant);
    const benefitsOpen = () => benefitsGateOpen(point, variant);

    it("gives the guide the access its windows allow", async () => {
      const response = await get(
        `/api/v1/guest/guides/${house.publicId}?lang=es`,
        scenario().cookie,
      );
      expect(response.statusCode).toBe(200);
      const view = response.json() as GuestGuide;
      const expected = guideOpen() ? "stay" : benefitsOpen() ? "benefits" : "house";
      expect(view.access).toBe(expected);
      if (expected !== "stay") {
        // Nothing of the guide past its window: no blocks, no locked fields, no Wi-Fi, no arrival.
        expect(view.blocks).toEqual([]);
        expect(view.lockedFields).toEqual([]);
        expect(view.wifi).toEqual({ network: null, fieldId: null, password: null });
        expect(view.checkIn.rows).toEqual([]);
        expect(view.address).toBeNull();
        expect(view.facts.checkInTime).toBeNull();
      }
      if (benefitsOpen()) {
        expect(view.benefits).toMatchObject({ code: { state: "active" } });
      } else {
        expect(view.benefits).toBeNull();
      }
    });

    it("reveals a locked field only inside the stay window", async () => {
      const response = await post(
        "/api/v1/guest/reveals",
        { publicId: house.publicId, fieldId: house.lockboxId },
        scenario().cookie,
      );
      if (variant === "working" && point === "during") {
        expect(response.statusCode, response.body).toBe(200);
        return;
      }
      expect(response.statusCode, response.body).toBe(409);
      const problem = response.json() as { code: string; state?: string };
      expect(problem.code).toBe("not_in_window");
      expect(problem.state).toBe(variant === "working" && point === "before" ? "before" : "ended");
    });

    it("serves the guide's photos only inside the stay window (follow-up 2 after #155)", async () => {
      const response = await get(
        `/api/v1/guest/media/${house.publicId}/${stepPhoto}/large`,
        scenario().cookie,
      );
      expect(response.statusCode, response.body).toBe(guideOpen() ? 302 : 404);
    });

    it("verifies the booking's code only inside the stay (follow-up 2 after #155)", async () => {
      const response = await post(
        "/api/v1/guest/verify",
        { publicId: house.publicId, code: "HMTEST0441" },
        scenario().cookie,
      );
      // The house asks for no code, so inside the stay the gate passes and nothing is to check.
      if (variant === "working" && point === "during") {
        expect(response.statusCode, response.body).toBe(204);
        return;
      }
      expect(response.statusCode, response.body).toBe(409);
      expect((response.json() as { code: string }).code).toBe("not_in_window");
    });

    it("lists extras and takes requests only inside the stay window", async () => {
      const list = await get(
        `/api/v1/guest/guides/${house.publicId}/extras?lang=es`,
        scenario().cookie,
      );
      expect(list.statusCode).toBe(guideOpen() ? 200 : 404);
      const requests = await get(
        `/api/v1/guest/extras/requests?publicId=${house.publicId}`,
        scenario().cookie,
      );
      expect(requests.statusCode).toBe(200);
      const body = requests.json() as { canRequest: boolean; reason: string | null };
      if (guideOpen()) {
        expect(body.reason).not.toBe("ended");
      } else {
        expect(body).toMatchObject({ canRequest: false, reason: "ended", requests: [] });
      }
    });

    it("refuses the chat past the stay window", async () => {
      if (guideOpen()) return; // An open chat would ask the assistant; the chat tests cover it.
      const response = await post(
        "/api/v1/guest/chat/messages",
        {
          publicId: house.publicId,
          clientId: randomUUID(),
          text: "¿Hay toallas de playa?",
          language: "es",
        },
        scenario().cookie,
      );
      expect(response.statusCode).toBe(401);
      const read = await get(`/api/v1/guest/chat?publicId=${house.publicId}`, scenario().cookie);
      expect(read.statusCode).toBe(200);
      expect((read.json() as { conversation: unknown }).conversation).toBeNull();
    });

    it("serves the Benefits list and a business only inside the Benefits window", async () => {
      const list = await get(
        `/api/v1/guest/guides/${house.publicId}/benefits?lang=es`,
        scenario().cookie,
      );
      expect(list.statusCode, list.body).toBe(benefitsOpen() ? 200 : 404);
      const one = await get(
        `/api/v1/guest/guides/${house.publicId}/benefits/businesses/${businessId}?lang=es`,
        scenario().cookie,
      );
      expect(one.statusCode, one.body).toBe(benefitsOpen() ? 200 : 404);
    });

    it("gives the stay its code and points only inside the Benefits window", async () => {
      const response = await get(
        `/api/v1/guest/benefits/me?publicId=${house.publicId}`,
        scenario().cookie,
      );
      if (!benefitsOpen()) {
        expect(response.statusCode).toBe(403);
        return;
      }
      expect(response.statusCode).toBe(200);
      const me = response.json() as GuestBenefitsMe;
      expect(me.code).toMatchObject({
        state: "active",
        code: await liveCode(db, scenario().stayId),
        validUntil: crDate(DATES[point][1] + 30),
      });
      expect(me.canReport).toBe(true);
    });

    it("takes a missing-purchase report only inside the Benefits window", async () => {
      const response = await post(
        "/api/v1/guest/benefits/missing-purchases",
        {
          publicId: house.publicId,
          businessId: otherCountryBusiness,
          purchaseDate: crDate(0),
          approxAmountCrc: 5000,
        },
        scenario().cookie,
      );
      // Inside the window, the gate passes and the form's own check answers (another country).
      expect(response.statusCode, response.body).toBe(benefitsOpen() ? 422 : 403);
    });

    it("lists and takes bookings only inside the Benefits window", async () => {
      const list = await get(
        `/api/v1/guest/bookings?publicId=${house.publicId}`,
        scenario().cookie,
      );
      expect(list.statusCode).toBe(benefitsOpen() ? 200 : 403);
      const create = await post(
        "/api/v1/guest/bookings",
        { publicId: house.publicId, businessId: randomUUID(), date: crDate(1) },
        scenario().cookie,
      );
      if (benefitsOpen()) {
        expect([401, 403]).not.toContain(create.statusCode);
      } else {
        expect(create.statusCode).toBe(403);
      }
    });

    it("says in the session what is open, with no stay dates past the stay window", async () => {
      const response = await get(
        `/api/v1/guest/session?publicId=${house.publicId}`,
        scenario().cookie,
      );
      const session = response.json() as GuestSession;
      if (benefitsOpen()) {
        expect(session.benefitsUntil).toBe(crDate(DATES[point][1] + 30));
      } else {
        expect(session.benefitsUntil).toBeUndefined();
      }
      if (guideOpen()) {
        expect(session.stay?.checkoutDate).toBe(crDate(DATES[point][1]));
      } else {
        expect(session.state).toBe("ended");
        expect(session.stay).toBeUndefined();
        expect(session.opensAt).toBeUndefined();
      }
    });

    it("opens a session on a new device only inside the Benefits window", async () => {
      const opened = await exchange(ctx, scenario().token);
      if (benefitsOpen()) {
        expect(opened.body.notice).toBeNull();
        expect(opened.cookie).toBeTruthy();
        // The cookie lasts until the end of the 30th day after checkout, in the house's zone.
        const maxAge = Number(/Max-Age=(\d+)/.exec(opened.setCookie ?? "")?.[1]);
        const endsAt = Date.parse(`${crDate(DATES[point][1] + 31)}T06:00:00Z`);
        expect(Math.abs(maxAge - (endsAt - Date.now()) / 1000)).toBeLessThan(120);
      } else {
        expect(opened.body.notice).not.toBeNull();
        expect(opened.setCookie).toBeNull();
      }
    });
  });
});

describe("two stays in one browser (ADR-0017)", () => {
  it("lets the newer stay's link win over an older one still in its Benefits window", async () => {
    const older = scenarios.get(keyOf("afterWindow", "working"))!;
    const newerStay = await addStay(ctx, team, house.propertyId, 150, 3);
    const { token } = await copyStayLink(ctx, team, house.propertyId, newerStay);
    const replaced = await exchange(ctx, token, older.cookie);
    expect(replaced.setCookie).toBeTruthy();
    expect(replaced.cookie).not.toBe(older.cookie);
    const me = (
      await get(`/api/v1/guest/benefits/me?publicId=${house.publicId}`, replaced.cookie!)
    ).json() as GuestBenefitsMe;
    expect(me.code).toMatchObject({ state: "active", code: await liveCode(db, newerStay) });
    const guide = (
      await get(`/api/v1/guest/guides/${house.publicId}?lang=es`, replaced.cookie!)
    ).json() as GuestGuide;
    expect(guide.access).toBe("stay");
  });
});

describe("the house link with the reservation's code (spec 040 FR-H01, ADR-0017)", () => {
  it("opens a Benefits-only session after the stay window, and nothing after day 30", async () => {
    for (const [point, open] of [
      ["afterWindow", true],
      ["day31", false],
    ] as const) {
      const { stayId } = scenarios.get(keyOf(point, "working"))!;
      const reference = `HMTEST${point === "afterWindow" ? "0101" : "0131"}`;
      await db.query(`UPDATE stay SET booking_reference = $1 WHERE id = $2`, [reference, stayId]);
      const response = await post("/api/v1/guest/stay-sessions/reservation", {
        publicId: house.publicId,
        reference,
      });
      expect(response.statusCode, response.body).toBe(200);
      const body = response.json() as { result: string; notice?: string | null };
      if (open) {
        expect(body).toMatchObject({ result: "open", notice: null });
      } else {
        expect(body.result).toBe("waiting");
      }
    }
  });
});
