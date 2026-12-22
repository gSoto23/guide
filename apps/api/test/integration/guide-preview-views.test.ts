import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuidePreview } from "@guidesk/contracts";
import { addDays, todayIn } from "@guidesk/domain";
import { qrData } from "../../src/benefits/qr.js";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  guideApi,
  LOCKBOX,
  publishedGuide,
  WIFI_PASSWORD,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032c US3 (T028, research R2): the preview is the guest page's own data for each view. It
 * carries the check-in card's rows as references and never a code's value; a public Wi-Fi
 * password shows as it does for guests; the Benefits card shows a fixed sample, and only where
 * the guest page shows the card. Looking records nothing. Fictional data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let house: PublishedGuide;
let unlisted: PublishedGuide;
let gateId: string;
const GATE = "582914";
const PLACE = {
  country: "SV",
  timeZone: "America/El_Salvador",
  pin: { latitude: 13.69, longitude: -89.22 },
};

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "preview-views");
  other = await seedTeam(ctx, db, "preview-views-otro");
  house = await publishedGuide(ctx, team, { name: "Casa Vistas", place: PLACE, publicWifi: true });
  unlisted = await publishedGuide(ctx, team, { name: "Casa Sin Pin", place: PLACE });
  await db.query(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [
    unlisted.propertyId,
  ]);
  await insertBusiness(db, { name: "Pupusería Prueba", country: "SV", ...PLACE.pin });
  const gate = await guideApi(
    ctx,
    team.owner,
    team,
    house.propertyId,
    "POST",
    "/guide/locked-fields",
    { kind: "gate_code", label: "Portón", value: GATE },
  );
  gateId = (gate.json() as { id: string }).id;
  await db.query(
    `UPDATE property SET access_method = 'gate_keybox', gate_code_field_id = $1,
       lockbox_code_field_id = $2, wifi_password_field_id = $3 WHERE id = $4`,
    [gateId, house.lockboxId, house.wifiId, house.propertyId],
  );
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const preview = (query: string, member = team.owner, propertyId = house.propertyId) =>
  guideApi(ctx, member, team, propertyId, "GET", `/guide/preview?source=draft&${query}`);

async function counts(): Promise<Record<string, number>> {
  const { rows } = await db.query<Record<string, string>>(
    `SELECT
       (SELECT count(*) FROM guide_open_daily WHERE workspace_id = $1) AS opens,
       (SELECT count(*) FROM guide_session WHERE workspace_id = $1) AS sessions,
       (SELECT coalesce(sum(replies), 0) FROM chat_usage_daily WHERE workspace_id = $1) AS replies,
       (SELECT count(*) FROM security_event
         WHERE workspace_id = $1 AND type = 'restricted_value.guest_revealed') AS reveals`,
    [team.workspaceId],
  );
  return Object.fromEntries(Object.entries(rows[0]!).map(([key, value]) => [key, Number(value)]));
}

describe("the preview views (spec 032c R2)", () => {
  it("returns the guest page with the check-in rows as references and no code value", async () => {
    for (const view of ["stay", "property", "outside"] as const) {
      const response = await preview(`view=${view}`);
      expect(response.statusCode, response.body).toBe(200);
      const body = response.json() as GuidePreview;
      expect(body).toMatchObject({ view, guidePublished: true });
      expect(response.body).not.toContain(GATE);
      expect(response.body).not.toContain(LOCKBOX);
      if (view === "stay") {
        expect(body.guide.access).toBe("stay");
        expect(body.guide.checkIn.rows).toEqual([
          { method: "gate", fieldId: gateId },
          { method: "keybox", fieldId: house.lockboxId },
        ]);
        // A password the host made public shows as it does for guests (FR-018).
        expect(body.guide.wifi.password).toBe(WIFI_PASSWORD);
      } else {
        // Spec 040 FR-H05: the house link alone and an ended stay see the house only.
        expect(body.guide.access).toBe("house");
        expect(body.guide.checkIn.rows).toEqual([]);
        expect(body.guide.wifi.password).toBeNull();
      }
    }
    expect(((await preview("lang=es")).json() as GuidePreview).view).toBe("property");
    expect((await preview("view=guest")).statusCode).toBe(422);
  });

  it("shows a sample Benefits code only where the guest page shows the card", async () => {
    const listed = (await preview("view=stay")).json() as GuidePreview;
    expect(listed.guide.benefits).toEqual({
      code: {
        state: "active",
        code: "EJEMPLO",
        validUntil: addDays(todayIn(PLACE.timeZone), 3),
        qr: qrData("EJEMPLO"),
      },
    });
    const noPin = (
      await preview("view=stay", team.owner, unlisted.propertyId)
    ).json() as GuidePreview;
    expect(noPin.guide.benefits).toBeNull();
  });

  it("records no open, session, reveal or reply", async () => {
    const before = await counts();
    for (const view of ["stay", "property", "outside"]) {
      expect((await preview(`view=${view}`)).statusCode).toBe(200);
      expect((await preview(`view=${view}&lang=en`, team.agent)).statusCode).toBe(200);
    }
    expect(await counts()).toEqual(before);
  });

  it("lets an invitado look and keeps other workspaces out", async () => {
    expect((await preview("view=stay", team.agent)).statusCode).toBe(200);
    const outsider = await wsApi(
      ctx,
      other.owner,
      "GET",
      team.workspaceId,
      `/properties/${house.propertyId}/guide/preview?source=draft&view=stay`,
    );
    expect(outsider.statusCode).toBe(404);
    const ownHouse = await wsApi(
      ctx,
      other.owner,
      "GET",
      other.workspaceId,
      `/properties/${house.propertyId}/guide/preview?source=draft&view=stay`,
    );
    expect(ownHouse.statusCode).toBe(404);
  });
});
