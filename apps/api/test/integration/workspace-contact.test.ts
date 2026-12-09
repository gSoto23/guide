import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { WorkspaceContact } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Cómo te llegan los pedidos» (spec 026 US3, T051, FR-024): the workspace's WhatsApp number and
 * email for extras requests and the urgent phone, saved by owners and admins with an optimistic
 * version. All phones and addresses are fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "contact");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const read = (member = team.owner, workspaceId = team.workspaceId) =>
  wsApi(ctx, member, "GET", workspaceId, "/contact");
const save = (body: object, member = team.owner) =>
  wsApi(ctx, member, "PUT", team.workspaceId, "/contact", body);

const BODY = {
  whatsappNumber: "+506 8888-7777",
  whatsappEnabled: true,
  email: "Pedidos@Example.com",
  emailEnabled: false,
  urgentPhone: null,
};

describe("workspace contact", () => {
  it("reads the defaults before anything is saved", async () => {
    const response = await read(team.agent);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      whatsappNumber: null,
      whatsappEnabled: false,
      email: null,
      emailEnabled: false,
      urgentPhone: null,
      version: 0,
    });
  });

  it("lets the owner save it, storing digits and a lowercase email", async () => {
    const response = await save({ ...BODY, version: 0 });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({
      whatsappNumber: "50688887777",
      whatsappEnabled: true,
      email: "pedidos@example.com",
      emailEnabled: false,
      urgentPhone: null,
      version: 1,
    });
    expect((await read(team.agent)).json()).toMatchObject({ version: 1, whatsappEnabled: true });
  });

  it("lets an admin save the next version, and refuses a stale one", async () => {
    const saved = await save(
      { ...BODY, emailEnabled: true, urgentPhone: "8777 6666", version: 1 },
      team.admin,
    );
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json()).toMatchObject({
      emailEnabled: true,
      urgentPhone: "50687776666",
      version: 2,
    });
    const stale = await save({ ...BODY, version: 1 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });
    const again = await save({ ...BODY, version: 0 });
    expect(again.statusCode).toBe(409);
  });

  it("refuses an Invitado", async () => {
    const response = await save({ ...BODY, version: 2 }, team.agent);
    expect(response.statusCode).toBe(403);
  });

  it("refuses an invalid phone, an invalid email and a channel without a value", async () => {
    const phone = await save({ ...BODY, whatsappNumber: "12", urgentPhone: "abc", version: 2 });
    expect(phone.statusCode).toBe(422);
    expect(phone.json()).toMatchObject({
      code: "validation_failed",
      fields: { whatsappNumber: ["invalid_phone"], urgentPhone: ["invalid_phone"] },
    });
    const email = await save({ ...BODY, email: "not-an-email", version: 2 });
    expect(email.statusCode).toBe(422);
    expect(email.json()).toMatchObject({ code: "validation_failed" });
    expect(Object.keys((email.json() as { fields: object }).fields)).toEqual(["email"]);
    const empty = await save({
      whatsappNumber: null,
      whatsappEnabled: true,
      email: null,
      emailEnabled: true,
      urgentPhone: null,
      version: 2,
    });
    expect(empty.statusCode).toBe(422);
    expect(empty.json()).toMatchObject({
      fields: { whatsappNumber: ["channel_without_value"], email: ["channel_without_value"] },
    });
    expect((await read()).json()).toMatchObject({ version: 2, whatsappNumber: "50688887777" });
  });

  it("keeps each workspace's contact apart", async () => {
    const other = await seedTeam(ctx, db, "contact-other");
    expect((await read(other.owner, other.workspaceId)).json()).toMatchObject({ version: 0 });
    const outside = await read(other.owner);
    expect([403, 404]).toContain(outside.statusCode);
    const contact = (await read()).json() as WorkspaceContact;
    expect(contact.whatsappNumber).toBe("50688887777");
  });
});
