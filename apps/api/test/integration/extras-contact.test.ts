import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ExtraInput,
  GuestGuide,
  GuestOwnServiceRequest,
  MemberExtra,
  PropertyExtrasContact,
} from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  enableRequestChannels,
  exchange,
  guest,
  HOST_EMAIL,
  HOST_WHATSAPP,
  houseSession,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { insertProperty, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * A house's own channel for extras requests (spec 032a Q6, T023): owners and admins set an
 * optional WhatsApp number and email in the house's «Ajustes» tab; each falls back to the
 * workspace's; guests of that house send requests there, while the guide's contact and urgent
 * phone stay the workspace's. All phones and addresses are fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let neighbour: PublishedGuide;

const HOUSE_WHATSAPP = "50677776666";

const path = (propertyId: string) => `/properties/${propertyId}/extras-contact`;
const read = (propertyId = house.propertyId, member = team.owner, workspaceId = team.workspaceId) =>
  wsApi(ctx, member, "GET", workspaceId, path(propertyId));
const save = (body: object, member = team.owner, propertyId = house.propertyId) =>
  wsApi(ctx, member, "PUT", team.workspaceId, path(propertyId), body);

const guideOf = async (publicId: string) => {
  const response = await guest(ctx, "GET", `/api/v1/guest/guides/${publicId}?lang=es`, {
    cookie: await houseSession(ctx, team, db, publicId),
  });
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as GuestGuide;
};

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "canal-casa");
  house = await publishedGuide(ctx, team);
  neighbour = await publishedGuide(ctx, team, { name: "Casa Vecina" });
  await enableRequestChannels(ctx, team);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the house's channel in «Ajustes» (FR-020)", () => {
  it("reads nothing of its own and the workspace's channel as the fallback", async () => {
    const response = await read(house.propertyId, team.agent);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual<PropertyExtrasContact>({
      whatsappNumber: null,
      email: null,
      workspace: { whatsappNumber: HOST_WHATSAPP, email: HOST_EMAIL },
    });
  });

  it("lets an owner and an admin set it, storing digits and a lowercase email", async () => {
    const owner = await save({ whatsappNumber: "+506 7777-6666", email: null });
    expect(owner.statusCode, owner.body).toBe(200);
    expect(owner.json()).toMatchObject({ whatsappNumber: HOUSE_WHATSAPP, email: null });
    const admin = await save(
      { whatsappNumber: HOUSE_WHATSAPP, email: "Casa@Example.com" },
      team.admin,
    );
    expect(admin.statusCode, admin.body).toBe(200);
    expect(admin.json()).toMatchObject({
      whatsappNumber: HOUSE_WHATSAPP,
      email: "casa@example.com",
    });
  });

  it("refuses an invitado, a bad phone, another workspace and a removed house", async () => {
    expect((await save({ whatsappNumber: null, email: null }, team.agent)).statusCode).toBe(403);
    const bad = await save({ whatsappNumber: "12", email: null });
    expect(bad.statusCode).toBe(422);
    const other = await seedTeam(ctx, db, "canal-casa-otro");
    expect((await read(house.propertyId, other.owner)).statusCode).toBe(404);
    const viaOwn = await wsApi(ctx, other.owner, "GET", other.workspaceId, path(house.propertyId));
    expect(viaOwn.statusCode).toBe(404);
    const removed = await insertProperty(db, team.workspaceId, { status: "removed" });
    expect((await read(removed)).statusCode).toBe(404);
  });
});

describe("what guests get (spec 026 FR-024, 032a Q6)", () => {
  it("sends this house's requests to its own number, and leaves the guide's contact alone", async () => {
    const own = await guideOf(house.publicId);
    expect(own.extrasChannels).toEqual({ whatsapp: true, email: true });
    expect(own.contact.whatsapp).toBe(HOST_WHATSAPP);
    expect(own.contact.email).toBe(HOST_EMAIL);
    expect(JSON.stringify(own)).not.toContain(HOUSE_WHATSAPP);

    const extra = (
      await wsApi(
        ctx,
        team.owner,
        "POST",
        team.workspaceId,
        `/properties/${house.propertyId}/extras`,
        {
          sourceLanguage: "es",
          name: { es: "Cena privada" },
          description: {},
          price: 40,
          currency: "USD",
          leadTimeHours: 0,
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          needsDate: false,
          needsTime: false,
          dateRange: "stay",
          maxPerStay: 3,
          preApproved: false,
          turnover: null,
          visible: true,
        } satisfies ExtraInput,
      )
    ).json() as MemberExtra;
    const stayId = await addStay(ctx, team, house.propertyId, 2, 3);
    const link = await copyStayLink(ctx, team, house.propertyId, stayId);
    const cookie = (await exchange(ctx, link.token)).cookie!;
    const made = await guest(ctx, "POST", "/api/v1/guest/extras/requests?lang=es", {
      payload: { publicId: house.publicId, quantity: 1, channel: "whatsapp", extraId: extra.id },
      cookie,
    });
    expect(made.statusCode, made.body).toBe(201);
    const request = made.json() as GuestOwnServiceRequest;
    expect(request.channelUrl!.startsWith(`https://wa.me/${HOUSE_WHATSAPP}?text=`)).toBe(true);
  });

  it("keeps the other houses on the workspace's channel", async () => {
    const next = await guideOf(neighbour.publicId);
    expect(next.extrasChannels).toEqual({ whatsapp: true, email: true });
    const contact = (await read(neighbour.propertyId)).json() as PropertyExtrasContact;
    expect(contact.whatsappNumber).toBeNull();
  });

  it("falls back field by field, and clearing both removes the house's channel", async () => {
    await db.query(
      `UPDATE workspace_contact SET whatsapp_enabled = false, email_enabled = false
        WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect((await guideOf(house.publicId)).extrasChannels).toEqual({ whatsapp: true, email: true });
    expect((await guideOf(neighbour.publicId)).extrasChannels).toEqual({
      whatsapp: false,
      email: false,
    });
    await save({ whatsappNumber: HOUSE_WHATSAPP, email: null });
    expect((await guideOf(house.publicId)).extrasChannels).toEqual({
      whatsapp: true,
      email: false,
    });
    const cleared = await save({ whatsappNumber: null, email: null });
    expect(cleared.json()).toMatchObject({ whatsappNumber: null, email: null });
    const rows = await db.query(`SELECT 1 FROM property_extras_contact WHERE property_id = $1`, [
      house.propertyId,
    ]);
    expect(rows.rowCount).toBe(0);
  });
});
