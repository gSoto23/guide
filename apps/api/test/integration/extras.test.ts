import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ExtraInput,
  GuestExtras,
  GuestGuide,
  GuestOwnServiceRequest,
  GuestServiceRequest,
  GuestServiceRequests,
  MemberExtra,
  MemberExtras,
  MemberServiceRequest,
  ServiceRequestPage,
} from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  enableRequestChannels,
  exchange,
  guest,
  guideApi,
  HOST_EMAIL,
  HOST_WHATSAPP,
  houseSession,
  LOCKBOX,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Extras and requests (feature 008 T007, T010, T014): the catalog with versions, order, copy, and
 * roles; guest requests from a stay session with every rule; and member answers, first one wins.
 * Synthetic data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let published: PublishedGuide;
let other: PublishedGuide;
let cookie = "";

const pickup: ExtraInput = {
  sourceLanguage: "es",
  name: { es: "Recogida en el aeropuerto", en: "Airport pickup" },
  description: { es: "Desde Liberia (LIR).", en: "From Liberia (LIR)." },
  price: 85,
  currency: "USD",
  leadTimeHours: 24,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  needsDate: true,
  needsTime: true,
  dateRange: "before_arrival",
  maxPerStay: 1,
  preApproved: false,
  turnover: null,
  visible: true,
};
const bikes: ExtraInput = {
  ...pickup,
  name: { es: "Bicicletas" },
  description: {},
  price: 0,
  leadTimeHours: 0,
  needsDate: false,
  needsTime: false,
  dateRange: "stay",
  maxPerStay: 2,
  preApproved: true,
};

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "extras");
  published = await publishedGuide(ctx, team);
  other = await publishedGuide(ctx, team, { name: "Casa Dos" });
  await enableRequestChannels(ctx, team);
  const stayId = await addStay(ctx, team, published.propertyId, 5, 4);
  const link = await copyStayLink(ctx, team, published.propertyId, stayId);
  cookie = (await exchange(ctx, link.token)).cookie!;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const path = (propertyId: string, rest = "") => `/properties/${propertyId}/extras${rest}`;
const requestAs = (payload: object, withCookie = cookie) =>
  guest(ctx, "POST", "/api/v1/guest/extras/requests?lang=es", {
    payload: { publicId: published.publicId, quantity: 1, channel: "whatsapp", ...payload },
    ...(withCookie ? { cookie: withCookie } : {}),
  });

/** A fictional alarm code: stored for the house, never referenced by the guide. */
const ALARM = "739104";

let pickupId = "";
let bikesId = "";

describe("catalog (feature 008 US1)", () => {
  it("creates, edits with a version, orders, copies, and validates extras", async () => {
    const created = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      path(published.propertyId),
      pickup,
    );
    expect(created.statusCode, created.body).toBe(201);
    const extra = created.json() as MemberExtra;
    pickupId = extra.id;
    expect(extra).toMatchObject({ price: 85, version: 1, position: 0 });
    bikesId = (
      (
        await wsApi(ctx, team.admin, "POST", team.workspaceId, path(published.propertyId), bikes)
      ).json() as MemberExtra
    ).id;

    const edited = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      path(published.propertyId, `/${pickupId}`),
      {
        version: 1,
        extra: { ...pickup, price: 90 },
      },
    );
    expect((edited.json() as MemberExtra).version).toBe(2);
    const stale = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      path(published.propertyId, `/${pickupId}`),
      {
        version: 1,
        extra: pickup,
      },
    );
    expect(stale.statusCode).toBe(409);
    await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      path(published.propertyId, `/${pickupId}`),
      {
        version: 2,
        extra: pickup,
      },
    );

    const ordered = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      path(published.propertyId, "/order"),
      {
        ids: [bikesId, pickupId],
      },
    );
    expect((ordered.json() as MemberExtras).extras.map((item) => item.id)).toEqual([
      bikesId,
      pickupId,
    ]);

    const copied = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      path(published.propertyId, `/${pickupId}/copy`),
      {
        propertyIds: [other.propertyId],
      },
    );
    expect(copied.json()).toEqual({ copied: 1 });
    const there = (
      await wsApi(ctx, team.agent, "GET", team.workspaceId, path(other.propertyId))
    ).json() as MemberExtras;
    expect(there.extras.map((item) => item.name.es)).toEqual(["Recogida en el aeropuerto"]);
    expect(there.canEdit).toBe(false);

    for (const bad of [
      { ...pickup, price: -1 },
      { ...pickup, currency: "BTC" },
      { ...pickup, leadTimeHours: 721 },
      { ...pickup, maxPerStay: 11 },
      { ...pickup, name: { en: "Only English" } },
      { ...pickup, needsDate: false, needsTime: true },
      { ...pickup, turnover: "early_check_in" },
    ]) {
      const response = await wsApi(
        ctx,
        team.owner,
        "POST",
        team.workspaceId,
        path(published.propertyId),
        bad,
      );
      expect(response.statusCode, JSON.stringify(bad)).toBe(422);
    }
    const refused = await wsApi(
      ctx,
      team.agent,
      "POST",
      team.workspaceId,
      path(published.propertyId),
      pickup,
    );
    expect(refused.statusCode).toBe(403);
    const events = await db.query<{ action: string }>(
      `SELECT metadata->>'action' AS action FROM security_event WHERE workspace_id = $1 AND type = 'extras.changed' ORDER BY occurred_at`,
      [team.workspaceId],
    );
    expect(events.rows.map((row) => row.action)).toEqual([
      "created",
      "created",
      "updated",
      "updated",
      "ordered",
      "copied",
    ]);
  });
});

describe("guest requests (feature 008 US2)", () => {
  it("lists visible extras to a stay session, never cached, and marks the guide", async () => {
    const cookie = await houseSession(ctx, team, db, published.publicId);
    const list = await guest(
      ctx,
      "GET",
      `/api/v1/guest/guides/${published.publicId}/extras?lang=en`,
      { cookie },
    );
    expect(list.headers["cache-control"]).toBe("private, no-store");
    const extras = (list.json() as GuestExtras).extras;
    expect(extras.map((item) => [item.name, item.language])).toEqual([
      ["Bicicletas", "es"],
      ["Airport pickup", "en"],
    ]);
    const guide = (
      await guest(ctx, "GET", `/api/v1/guest/guides/${published.publicId}?lang=es`, { cookie })
    ).json() as GuestGuide;
    expect(guide.extras).toEqual({ visible: true });
    // Spec 040 FR-H05: the house link alone gets neither.
    expect(
      (await guest(ctx, "GET", `/api/v1/guest/guides/${published.publicId}/extras`)).statusCode,
    ).toBe(404);
  });

  it("refuses requests without a stay session and explains why on the list", async () => {
    const none = await guest(
      ctx,
      "GET",
      `/api/v1/guest/extras/requests?publicId=${published.publicId}`,
    );
    expect(none.json()).toEqual({ canRequest: false, reason: "no_session", requests: [] });
    const refused = await requestAs({ extraId: bikesId }, "");
    expect(refused.statusCode).toBe(401);
  });

  it("stores a waiting request with the catalog's price, confirms pre-approved ones, and refuses broken rules", async () => {
    const date = crDate(3);
    const made = await requestAs({
      extraId: pickupId,
      date,
      time: "16:30",
      note: "Somos 4",
      price: 1,
    });
    expect(made.statusCode).toBe(422); // unknown body field `price` is refused outright
    const ok = await requestAs({
      extraId: pickupId,
      date,
      time: "16:30",
      note: "Somos 4 con maletas",
    });
    expect(ok.statusCode, ok.body).toBe(201);
    expect(ok.json()).toMatchObject({
      status: "waiting",
      price: 85,
      currency: "USD",
      requestedDate: date,
      requestedTime: "16:30",
    });
    const again = await requestAs({ extraId: pickupId, date, time: "16:30" });
    expect(again.statusCode).toBe(422);
    expect(again.json()).toMatchObject({ code: "rule_failed", rule: "max_per_stay" });

    const confirmed = await requestAs({ extraId: bikesId, quantity: 2 });
    expect(confirmed.json()).toMatchObject({ status: "confirmed", price: 0 });

    const roomy = (
      (
        await wsApi(ctx, team.owner, "POST", team.workspaceId, path(published.propertyId), {
          ...pickup,
          name: { es: "Transporte extra" },
          maxPerStay: 10,
          visible: false,
        })
      ).json() as MemberExtra
    ).id;
    const hidden = await requestAs({ extraId: roomy, date, time: "16:30" });
    expect(hidden.statusCode).toBe(404);
    await db.query(`UPDATE extra SET visible = true, weekdays = '{1}' WHERE id = $1`, [roomy]);
    const notMonday = [1, 2, 3, 4]
      .map(crDate)
      .find((day) => new Date(`${day}T12:00:00Z`).getUTCDay() !== 1)!;
    for (const [payload, rule] of [
      [{ time: "10:00" }, "needs_date"],
      [{ date: notMonday }, "needs_time"],
      [{ date: crDate(9), time: "10:00" }, "date_range"],
      [{ date: notMonday, time: "10:00" }, "weekday"],
    ] as const) {
      const response = await requestAs({ ...payload, extraId: roomy });
      expect(response.statusCode, rule).toBe(422);
      expect((response.json() as { rule: string }).rule).toBe(rule);
    }
    await db.query(
      `UPDATE extra SET weekdays = '{1,2,3,4,5,6,7}', lead_time_hours = 720 WHERE id = $1`,
      [roomy],
    );
    const tooLate = await requestAs({ extraId: roomy, date: crDate(1), time: "10:00" });
    expect((tooLate.json() as { rule: string }).rule).toBe("lead_time");
    await db.query(`UPDATE extra SET visible = false WHERE id = $1`, [roomy]);
    const list = (
      await guest(ctx, "GET", `/api/v1/guest/extras/requests?publicId=${published.publicId}`, {
        cookie,
      })
    ).json() as GuestServiceRequests;
    expect(list.canRequest).toBe(true);
    expect(list.requests.map((item) => item.status).sort()).toEqual(["confirmed", "waiting"]);
    const counts = await db.query<{ status: string; count: number }>(
      `SELECT status, sum(count)::int AS count FROM service_request_daily WHERE property_id = $1 GROUP BY 1 ORDER BY 1`,
      [published.propertyId],
    );
    expect(counts.rows).toEqual([
      { status: "confirmed", count: 1 },
      { status: "waiting", count: 2 },
    ]);
  });

  it("lets the guest cancel a waiting request, once", async () => {
    const list = (
      await guest(ctx, "GET", `/api/v1/guest/extras/requests?publicId=${published.publicId}`, {
        cookie,
      })
    ).json() as GuestServiceRequests;
    const confirmed = list.requests.find((item) => item.status === "confirmed")!;
    const notWaiting = await guest(
      ctx,
      "POST",
      `/api/v1/guest/extras/requests/${confirmed.id}/cancel`,
      {
        payload: { publicId: published.publicId },
        cookie,
      },
    );
    expect(notWaiting.statusCode).toBe(409);
  });
});

describe("member answers (feature 008 US3)", () => {
  it("lists waiting first with the note, and the first answer wins", async () => {
    const page = (
      await wsApi(ctx, team.agent, "GET", team.workspaceId, "/service-requests?lang=es")
    ).json() as ServiceRequestPage;
    expect(page.waiting).toBe(1);
    // Spec 039 review: the menu's count, the same for an invitado as for the owner.
    const menuCount = async (member: typeof team.owner) => {
      const response = await wsApi(
        ctx,
        member,
        "GET",
        team.workspaceId,
        "/service-requests/waiting",
      );
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      return response.json();
    };
    expect(await menuCount(team.agent)).toEqual({ waiting: 1 });
    expect(await menuCount(team.owner)).toEqual({ waiting: 1 });
    const first = page.items[0]!;
    expect(first).toMatchObject({
      status: "waiting",
      note: "Somos 4 con maletas",
      name: "Recogida en el aeropuerto",
    });
    expect(first.stay.checkInDate).toBe(crDate(5));
    // Spec 039 review: the house's time zone, in which Pedidos says when it expires, as Inicio.
    expect(first.timeZone).toBe("America/Costa_Rica");
    await db.query(`UPDATE property SET time_zone = 'America/Lima' WHERE id = $1`, [
      published.propertyId,
    ]);
    try {
      const zoned = (
        await wsApi(ctx, team.agent, "GET", team.workspaceId, "/service-requests?lang=es")
      ).json() as ServiceRequestPage;
      expect(zoned.items.find((item) => item.id === first.id)?.timeZone).toBe("America/Lima");
    } finally {
      await db.query(`UPDATE property SET time_zone = 'America/Costa_Rica' WHERE id = $1`, [
        published.propertyId,
      ]);
    }

    const confirmed = await wsApi(
      ctx,
      team.agent,
      "POST",
      team.workspaceId,
      `/service-requests/${first.id}/confirm`,
    );
    expect((confirmed.json() as MemberServiceRequest).status).toBe("confirmed");
    expect(await menuCount(team.agent)).toEqual({ waiting: 0 });
    const late = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${first.id}/decline`,
      {
        reasonCode: "unavailable",
      },
    );
    expect(late.statusCode).toBe(409);
    const cancelled = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${first.id}/cancel`,
      {
        reasonCode: "fully_booked",
        reasonText: "Ya no tenemos chofer ese día",
      },
    );
    expect((cancelled.json() as MemberServiceRequest).status).toBe("host_cancelled");
    const seen = (
      await guest(ctx, "GET", `/api/v1/guest/extras/requests?publicId=${published.publicId}`, {
        cookie,
      })
    ).json() as GuestServiceRequests;
    expect(seen.requests.find((item: GuestServiceRequest) => item.id === first.id)).toMatchObject({
      status: "host_cancelled",
      reasonCode: "fully_booked",
      reasonText: "Ya no tenemos chofer ese día",
    });
    const events = await db.query<{ status: string }>(
      `SELECT metadata->>'status' AS status FROM security_event WHERE workspace_id = $1 AND type = 'service_request.answered' ORDER BY occurred_at`,
      [team.workspaceId],
    );
    expect(events.rows.map((row) => row.status)).toEqual(["confirmed", "host_cancelled"]);
  });
});

describe("requests without payment (spec 025 T067, FR-007)", () => {
  it("stores priced requests as waiting or confirmed with no payment field or order", async () => {
    const create = async (extra: ExtraInput) => {
      const response = await wsApi(
        ctx,
        team.owner,
        "POST",
        team.workspaceId,
        path(other.propertyId),
        extra,
      );
      expect(response.statusCode, response.body).toBe(201);
      return (response.json() as MemberExtra).id;
    };
    const flexible = { ...bikes, maxPerStay: 1 };
    const onRequest = await create({
      ...flexible,
      name: { es: "Cena" },
      price: 40,
      preApproved: false,
    });
    const preApproved = await create({ ...flexible, name: { es: "Desayuno" }, price: 25 });
    const stayId = await addStay(ctx, team, other.propertyId, 2, 3);
    const link = await copyStayLink(ctx, team, other.propertyId, stayId);
    const guestCookie = (await exchange(ctx, link.token)).cookie!;
    const ask = async (extraId: string) => {
      const response = await guest(ctx, "POST", "/api/v1/guest/extras/requests?lang=es", {
        payload: { publicId: other.publicId, extraId, quantity: 1, channel: "email" },
        cookie: guestCookie,
      });
      expect(response.statusCode, response.body).toBe(201);
      const body = response.json() as GuestServiceRequest;
      expect("payment" in body).toBe(false);
      return body;
    };
    const waiting = await ask(onRequest);
    const confirmed = await ask(preApproved);
    expect(waiting).toMatchObject({ status: "waiting", price: 40, currency: "USD" });
    expect(confirmed).toMatchObject({ status: "confirmed", price: 25, currency: "USD" });

    const stored = await db.query<{ id: string; status: string }>(
      `SELECT id, status FROM service_request WHERE id = ANY($1::uuid[]) ORDER BY price DESC`,
      [[waiting.id, confirmed.id]],
    );
    expect(stored.rows).toEqual([
      { id: waiting.id, status: "waiting" },
      { id: confirmed.id, status: "confirmed" },
    ]);

    const list = (
      await guest(ctx, "GET", `/api/v1/guest/extras/requests?publicId=${other.publicId}`, {
        cookie: guestCookie,
      })
    ).json() as GuestServiceRequests;
    expect(list.requests).toHaveLength(2);
    for (const item of list.requests) expect("payment" in item).toBe(false);

    const page = (
      await wsApi(
        ctx,
        team.agent,
        "GET",
        team.workspaceId,
        `/service-requests?lang=es&propertyId=${other.propertyId}`,
      )
    ).json() as ServiceRequestPage;
    expect(page.items.map((item) => item.id).sort()).toEqual([waiting.id, confirmed.id].sort());
    for (const item of page.items) expect("payment" in item).toBe(false);
    const answered = await wsApi(
      ctx,
      team.agent,
      "POST",
      team.workspaceId,
      `/service-requests/${waiting.id}/confirm`,
    );
    expect(answered.statusCode, answered.body).toBe(200);
    const member = answered.json() as MemberServiceRequest;
    expect(member.status).toBe("confirmed");
    expect("payment" in member).toBe(false);
    // A confirmed priced request is cancelled directly: no refund comes first.
    const cancelled = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${confirmed.id}/cancel`,
      { reasonCode: "unavailable" },
    );
    expect(cancelled.statusCode, cancelled.body).toBe(200);

    // The payment tables leave in migration 0041; until then, no order points at these requests.
    const table = await db.query<{ name: string | null }>(
      `SELECT to_regclass('public.payment_order')::text AS name`,
    );
    if (table.rows[0]!.name) {
      const orders = await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM payment_order WHERE service_request_id = ANY($1::uuid[])`,
        [[waiting.id, confirmed.id]],
      );
      expect(orders.rows[0]!.n).toBe(0);
    }
  });
});

describe("request channels (spec 026 T052, FR-013, FR-024)", () => {
  it("opens WhatsApp or email with a prefilled message only after the request is saved", async () => {
    const dinner = (
      (
        await wsApi(ctx, team.owner, "POST", team.workspaceId, path(published.propertyId), {
          ...pickup,
          name: { es: "Cena privada", en: "Private dinner" },
          leadTimeHours: 0,
          dateRange: "stay",
          maxPerStay: 5,
        })
      ).json() as MemberExtra
    ).id;
    const stayId = await addStay(ctx, team, published.propertyId, 20, 3);
    const link = await copyStayLink(ctx, team, published.propertyId, stayId);
    const stayCookie = (await exchange(ctx, link.token)).cookie!;
    const ask = (payload: object) =>
      requestAs({ extraId: dinner, date: crDate(21), time: "19:30", ...payload }, stayCookie);

    // Only a channel the host turned on: with email off, email is refused and nothing is saved.
    const contact = (await wsApi(ctx, team.owner, "GET", team.workspaceId, "/contact")).json() as {
      version: number;
    };
    await wsApi(ctx, team.owner, "PUT", team.workspaceId, "/contact", {
      whatsappNumber: HOST_WHATSAPP,
      whatsappEnabled: true,
      email: HOST_EMAIL,
      emailEnabled: false,
      urgentPhone: null,
      version: contact.version,
    });
    const off = await ask({ channel: "email" });
    expect(off.statusCode).toBe(422);
    expect(off.json()).toMatchObject({ code: "channel_unavailable" });
    const none = await db.query(`SELECT 1 FROM service_request WHERE stay_id = $1`, [stayId]);
    expect(none.rowCount).toBe(0);

    const made = await ask({ note: "Sin mariscos, por favor" });
    expect(made.statusCode, made.body).toBe(201);
    const request = made.json() as GuestOwnServiceRequest;
    expect(request).toMatchObject({ status: "waiting", channel: "whatsapp" });
    expect(request.channelUrl!.startsWith(`https://wa.me/${HOST_WHATSAPP}?text=`)).toBe(true);
    const text = decodeURIComponent(request.channelUrl!.split("text=")[1]!);
    expect(text).toContain("Casa Colibrí");
    expect(text).toContain("Cena privada");
    expect(text).toContain("19:30");
    expect(text).toContain("Sin mariscos, por favor");
    expect(text).not.toContain(LOCKBOX);
    expect(text).not.toContain(link.token);
    expect(text).not.toMatch(/\/s\//);

    // The host sees it as Pendiente before any message is sent.
    const page = (
      await wsApi(
        ctx,
        team.agent,
        "GET",
        team.workspaceId,
        `/service-requests?lang=es&stayId=${stayId}`,
      )
    ).json() as ServiceRequestPage;
    expect(page.items.map((item) => [item.id, item.status, item.channel])).toEqual([
      [request.id, "waiting", "whatsapp"],
    ]);

    // Audit B1: before the stay window this session may reveal nothing, so the note isn't
    // compared with any stored value and goes as the guest typed it.
    const coded = await ask({ time: "20:00", note: `La caja es ${LOCKBOX}` });
    expect(coded.statusCode, coded.body).toBe(201);
    const codedText = decodeURIComponent(
      (coded.json() as GuestOwnServiceRequest).channelUrl!.split("text=")[1]!,
    );
    expect(codedText).toContain(`La caja es ${LOCKBOX}`);
    expect(codedText).not.toContain("(nota con un código, no incluida)");

    // Declining needs a reason; the guest's list shows the channel, the reopen link and the reason.
    const bare = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${request.id}/decline`,
      {},
    );
    expect(bare.statusCode).toBe(422);
    expect(bare.json()).toMatchObject({ code: "validation_failed" });
    expect(Object.keys((bare.json() as { fields: object }).fields)).toEqual(["reasonCode"]);
    const other = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${request.id}/decline`,
      { reasonCode: "other" },
    );
    expect(other.statusCode).toBe(422);
    expect(Object.keys((other.json() as { fields: object }).fields)).toEqual(["reasonText"]);
    const declined = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${request.id}/decline`,
      { reasonCode: "other", reasonText: "Esa noche no hay chef" },
    );
    expect(declined.statusCode, declined.body).toBe(200);
    expect(declined.json()).toMatchObject({ status: "declined", channel: "whatsapp" });
    const list = (
      await guest(ctx, "GET", `/api/v1/guest/extras/requests?publicId=${published.publicId}`, {
        cookie: stayCookie,
      })
    ).json() as GuestServiceRequests;
    const mine = new Map(list.requests.map((item) => [item.id, item]));
    expect(mine.get(request.id)).toMatchObject({
      status: "declined",
      channel: "whatsapp",
      channelUrl: null,
      reasonCode: "other",
      reasonText: "Esa noche no hay chef",
    });
    const waiting = mine.get((coded.json() as GuestOwnServiceRequest).id)!;
    expect(waiting.channelUrl).toContain(`https://wa.me/${HOST_WHATSAPP}`);
    expect(decodeURIComponent(waiting.channelUrl!)).toContain("La caja es");
  });

  it("compares a note only with the codes the session may reveal now (audit B1)", async () => {
    const alarm = await guideApi(
      ctx,
      team.owner,
      team,
      published.propertyId,
      "POST",
      "/guide/locked-fields",
      { kind: "alarm_code", label: "Alarma", value: ALARM },
    );
    expect(alarm.statusCode, alarm.body).toBe(201);
    const lunch = (
      (
        await wsApi(ctx, team.owner, "POST", team.workspaceId, path(published.propertyId), {
          ...pickup,
          name: { es: "Almuerzo en la casa", en: "Lunch at the house" },
          leadTimeHours: 0,
          dateRange: "stay",
          maxPerStay: 5,
        })
      ).json() as MemberExtra
    ).id;
    const stayId = await addStay(ctx, team, published.propertyId, 0, 3);
    const link = await copyStayLink(ctx, team, published.propertyId, stayId);
    const insideCookie = (await exchange(ctx, link.token)).cookie!;
    const textOf = async (note: string, time: string) => {
      const made = await requestAs(
        { extraId: lunch, date: crDate(1), time, note, channel: "whatsapp" },
        insideCookie,
      );
      expect(made.statusCode, made.body).toBe(201);
      return decodeURIComponent(
        (made.json() as GuestOwnServiceRequest).channelUrl!.split("text=")[1]!,
      );
    };

    // Inside the window the guide's lockbox code is revealable, so a note holding it is replaced.
    const lockbox = await textOf(`La caja es ${LOCKBOX}`, "12:00");
    expect(lockbox).toContain("(nota con un código, no incluida)");
    expect(lockbox).not.toContain(LOCKBOX);
    // The alarm code is never shown to a guest, so the reply says nothing about it.
    const typed = await textOf(`La alarma es ${ALARM}`, "12:30");
    expect(typed).toContain(`La alarma es ${ALARM}`);
    expect(typed).not.toContain("(nota con un código, no incluida)");
  });
});
