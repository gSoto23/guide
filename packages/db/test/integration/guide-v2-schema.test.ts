import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDb,
  guide,
  guideItem,
  guideSection,
  mediaObject,
  property,
  restrictedValue,
  serviceRequest,
  stay,
  user,
  workspace,
  workspaceDataKey,
  type DbHandle,
} from "../../src/index.js";

/**
 * Spec 026 schema (migrations 0043 and 0044): the house data checks, the card-code designation
 * trigger, the request channel and the new item and media kinds. Fictional data, system context.
 */
let handle: DbHandle;
const owner = `owner-${randomUUID()}`;
const ws = randomUUID();
let dataKeyId = "";
let propA = "";
let propB = "";

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

async function newProperty(): Promise<string> {
  const [row] = await handle.db
    .insert(property)
    .values({
      workspaceId: ws,
      name: "Casa",
      country: "CR",
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: owner,
    })
    .returning({ id: property.id });
  return row!.id;
}

async function newCode(
  propertyId: string,
  kind: "gate_code" | "lockbox_code" | "wifi_password" | "door_code",
): Promise<string> {
  const [row] = await handle.db
    .insert(restrictedValue)
    .values({
      workspaceId: ws,
      propertyId,
      kind,
      label: "Código",
      valueCiphertext: randomBytes(32),
      dataKeyId,
      source: "host",
    })
    .returning({ id: restrictedValue.id });
  return row!.id;
}

function update(propertyId: string, values: Partial<typeof property.$inferInsert>) {
  return handle.db.update(property).set(values).where(eq(property.id, propertyId));
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db.insert(user).values({ id: owner, name: owner, email: `${owner}@example.com` });
  await handle.db.insert(workspace).values({ id: ws, name: "W", createdBy: owner });
  const [key] = await handle.db
    .insert(workspaceDataKey)
    .values({ workspaceId: ws, wrappedKey: randomBytes(48), kmsKeyId: "local" })
    .returning({ id: workspaceDataKey.id });
  dataKeyId = key!.id;
  propA = await newProperty();
  propB = await newProperty();
});

afterAll(async () => {
  await handle.pool.end();
});

describe("spec 026 house data columns", () => {
  it("stores a full house record", async () => {
    await update(propA, {
      accessMethod: "gate_keybox",
      checkInNote: "La caja está junto al portón.",
      wifiNetwork: "CasaPlaya",
      districtCode: "60110",
      latitude: 9.6297,
      longitude: -85.1525,
      healthCenterName: "EBAIS Montezuma",
      healthCenterPhone: "26420000",
      healthCenterHours: "L a V, 7:00 a 16:00",
      healthCenterLatitude: 9.6551,
      healthCenterLongitude: -85.0689,
    });
    const [row] = await handle.db
      .select({ method: property.accessMethod, lat: property.latitude })
      .from(property)
      .where(eq(property.id, propA));
    expect(row).toEqual({ method: "gate_keybox", lat: 9.6297 });
  });

  it("rejects values outside the data model's rules", async () => {
    await expectDbError(update(propB, { accessMethod: "drone" as never }), /access_method_valid/);
    await expectDbError(update(propB, { checkInNote: "x".repeat(201) }), /check_in_note_length/);
    await expectDbError(update(propB, { wifiNetwork: "w".repeat(65) }), /wifi_network_length/);
    await expectDbError(update(propB, { latitude: 9.9 }), /property_pin_valid/);
    await expectDbError(update(propB, { latitude: 91, longitude: 0 }), /property_pin_valid/);
    await expectDbError(update(propB, { districtCode: "1010A" }), /district_code_valid/);
    await expectDbError(
      update(propB, { districtCode: "10101", country: "MX" }),
      /district_code_valid/,
    );
    await expectDbError(update(propB, { healthCenterPhone: "26420000" }), /health_center_valid/);
    await expectDbError(
      update(propB, { healthCenterName: "EBAIS", healthCenterLatitude: 9.6 }),
      /health_center_pin_valid/,
    );
  });
});

describe("spec 026 card-code designation", () => {
  it("accepts a code of the same property with the matching kind", async () => {
    const gate = await newCode(propA, "gate_code");
    const lockbox = await newCode(propA, "lockbox_code");
    const wifi = await newCode(propA, "wifi_password");
    await update(propA, {
      gateCodeFieldId: gate,
      lockboxCodeFieldId: lockbox,
      wifiPasswordFieldId: wifi,
    });
    await handle.db.delete(restrictedValue).where(eq(restrictedValue.id, gate));
    const [row] = await handle.db
      .select({ gate: property.gateCodeFieldId, lockbox: property.lockboxCodeFieldId })
      .from(property)
      .where(eq(property.id, propA));
    expect(row).toEqual({ gate: null, lockbox });
  });

  it("rejects another property's code or the wrong kind", async () => {
    const otherGate = await newCode(propB, "gate_code");
    const door = await newCode(propA, "door_code");
    await expectDbError(update(propA, { gateCodeFieldId: otherGate }), /gate_code_field_id/);
    await expectDbError(update(propA, { lockboxCodeFieldId: door }), /lockbox_code_field_id/);
    await expectDbError(update(propA, { wifiPasswordFieldId: door }), /wifi_password_field_id/);
  });
});

describe("spec 026 request channel and block kinds", () => {
  it("allows only whatsapp or email as a request channel", async () => {
    const [aStay] = await handle.db
      .insert(stay)
      .values({
        workspaceId: ws,
        propertyId: propA,
        source: "manual",
        checkInDate: "2026-12-11",
        checkoutDate: "2026-12-15",
        channel: "Directo",
      })
      .returning({ id: stay.id });
    const insert = (channel: (typeof serviceRequest.$inferInsert)["channel"]) =>
      handle.db.insert(serviceRequest).values({
        workspaceId: ws,
        propertyId: propA,
        stayId: aStay!.id,
        extraName: { es: "Desayuno" },
        sourceLanguage: "es",
        price: 10,
        currency: "USD",
        expiresAt: new Date(),
        channel,
      });
    await insert("whatsapp");
    await insert(null);
    await expectDbError(insert("sms" as "email"), /service_request_channel_valid/);
  });

  it("stores step items with or without a photo and document items with their media", async () => {
    const [g] = await handle.db
      .insert(guide)
      .values({ workspaceId: ws, propertyId: propA })
      .returning({ id: guide.id });
    const [section] = await handle.db
      .insert(guideSection)
      .values({ workspaceId: ws, guideId: g!.id, kind: "arrival", position: 0 })
      .returning({ id: guideSection.id });
    const [pdf] = await handle.db
      .insert(mediaObject)
      .values({ workspaceId: ws, kind: "document", objectPrefix: `media/${ws}/${randomUUID()}/` })
      .returning({ id: mediaObject.id });
    const item = (
      kind: (typeof guideItem.$inferInsert)["kind"],
      mediaId: string | null,
      position: number,
    ) =>
      handle.db.insert(guideItem).values({
        workspaceId: ws,
        sectionId: section!.id,
        kind,
        position,
        source: "host",
        reviewedAt: new Date(),
        sourceLanguage: "es",
        mediaId,
      });
    await item("step", null, 0);
    await item("step", pdf!.id, 1);
    await item("document", pdf!.id, 2);
    await expectDbError(item("document", null, 3), /guide_item_media/);
    await expectDbError(item("text", pdf!.id, 4), /guide_item_media/);
  });
});
