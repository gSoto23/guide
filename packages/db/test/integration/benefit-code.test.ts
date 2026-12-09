import { randomUUID } from "node:crypto";
import { BENEFIT_CODE_PATTERN, addDays } from "@guidesk/domain";
import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  benefitCode,
  createDb,
  membership,
  property,
  stay,
  user,
  withRlsContext,
  workspace,
  zone,
  zoneDistrict,
  type DbHandle,
} from "../../src/index.js";

/**
 * Spec 028 US1 (T013, research R3, R4): codes are created and revoked by the database for every
 * stay write, and only the extension may change afterwards. Fictional data.
 */
let handle: DbHandle;
const owner = `owner-${randomUUID()}`;
const agent = `agent-${randomUUID()}`;
const outsider = `outsider-${randomUUID()}`;
const ws = randomUUID();
const otherWs = randomUUID();
let laFortuna = "";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
const day = (offset: number) => addDays(today(), offset);

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

async function aProperty(values: { country?: string | null; districtCode?: string | null }) {
  const [row] = await handle.db
    .insert(property)
    .values({
      workspaceId: ws,
      name: `Casa ${randomUUID().slice(0, 6)}`,
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: owner,
      timeZone: "America/Costa_Rica",
      country: values.country === undefined ? "CR" : values.country,
      districtCode: values.districtCode === undefined ? "21007" : values.districtCode,
    })
    .returning({ id: property.id });
  return row!.id;
}

async function aStay(
  propertyId: string,
  values: Partial<typeof stay.$inferInsert> = {},
): Promise<string> {
  const [row] = await handle.db
    .insert(stay)
    .values({
      workspaceId: ws,
      propertyId,
      source: "manual",
      checkInDate: day(-1),
      checkoutDate: day(3),
      channel: "Directo",
      ...values,
    })
    .returning({ id: stay.id });
  return row!.id;
}

async function codesOf(stayId: string) {
  return handle.db
    .select()
    .from(benefitCode)
    .where(eq(benefitCode.stayId, stayId))
    .orderBy(benefitCode.createdAt);
}

async function liveCode(stayId: string) {
  const [row] = await handle.db
    .select()
    .from(benefitCode)
    .where(and(eq(benefitCode.stayId, stayId), isNull(benefitCode.revokedAt)));
  return row;
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db
    .insert(user)
    .values([owner, agent, outsider].map((id) => ({ id, name: id, email: `${id}@example.com` })));
  await handle.db.insert(workspace).values([
    { id: ws, name: "Benefits", createdBy: owner },
    { id: otherWs, name: "Other", createdBy: outsider },
  ]);
  await handle.db.insert(membership).values([
    { workspaceId: ws, userId: owner, role: "owner" },
    { workspaceId: ws, userId: agent, role: "agent" },
    { workspaceId: otherWs, userId: outsider, role: "owner" },
  ]);
  const [seeded] = await handle.db
    .select({ id: zone.id, prefix: zone.codePrefix })
    .from(zone)
    .where(eq(zone.slug, "la-fortuna"));
  laFortuna = seeded!.id;
  expect(seeded!.prefix).toBe("LF");
});

afterAll(async () => {
  await handle.pool.end();
});

describe("seed", () => {
  it("maps La Fortuna's distrito to its zone", async () => {
    const rows = await handle.db
      .select()
      .from(zoneDistrict)
      .where(eq(zoneDistrict.zoneId, laFortuna));
    expect(rows.map((row) => row.districtCode)).toContain("21007");
  });
});

describe("code creation (FR-001, FR-002)", () => {
  it("gives a stay in a mapped distrito one code with the zone's prefix", async () => {
    const stayId = await aStay(await aProperty({}));
    const codes = await codesOf(stayId);
    expect(codes).toHaveLength(1);
    expect(codes[0]!.code).toMatch(BENEFIT_CODE_PATTERN);
    expect(codes[0]!.code.startsWith("LF-")).toBe(true);
    expect(codes[0]!.workspaceId).toBe(ws);
    expect(codes[0]!.zoneId).toBe(laFortuna);
  });

  it("gives no code without a distrito, outside a zone or outside Costa Rica", async () => {
    for (const place of [
      { districtCode: null },
      { districtCode: "10201" },
      { country: "US", districtCode: null },
      { country: null, districtCode: null },
    ]) {
      expect(await codesOf(await aStay(await aProperty(place)))).toHaveLength(0);
    }
  });

  it("gives no code to a possible block or a duplicate, until that changes", async () => {
    const propertyId = await aProperty({});
    const block = await aStay(propertyId, { mayBeBlock: true });
    expect(await codesOf(block)).toHaveLength(0);
    await handle.db.update(stay).set({ mayBeBlock: false }).where(eq(stay.id, block));
    expect(await codesOf(block)).toHaveLength(1);

    const original = await aStay(propertyId);
    const duplicate = await aStay(propertyId, { duplicateOfId: original });
    expect(await codesOf(duplicate)).toHaveLength(0);
  });

  it("gives no code to a stay that has already ended", async () => {
    const past = await aStay(await aProperty({}), { checkInDate: day(-6), checkoutDate: day(-1) });
    expect(await codesOf(past)).toHaveLength(0);
  });

  it("gives a future stay its code now", async () => {
    const future = await aStay(await aProperty({}), {
      checkInDate: day(20),
      checkoutDate: day(25),
    });
    expect(await liveCode(future)).toBeDefined();
  });
});

describe("revocation (FR-001)", () => {
  it("revokes on cancel and hide, and draws a new code on reactivation", async () => {
    const stayId = await aStay(await aProperty({}));
    const first = (await liveCode(stayId))!;
    await handle.db.update(stay).set({ status: "cancelled" }).where(eq(stay.id, stayId));
    expect(await liveCode(stayId)).toBeUndefined();
    await handle.db.update(stay).set({ status: "active" }).where(eq(stay.id, stayId));
    const second = (await liveCode(stayId))!;
    expect(second.code).not.toBe(first.code);
    await handle.db.update(stay).set({ status: "hidden" }).where(eq(stay.id, stayId));
    expect(await liveCode(stayId)).toBeUndefined();
    const all = await codesOf(stayId);
    expect(all).toHaveLength(2);
    expect(all.every((row) => row.revokedAt !== null)).toBe(true);
  });

  it("keeps the same code when the dates move", async () => {
    const stayId = await aStay(await aProperty({}));
    const before = (await liveCode(stayId))!;
    await handle.db
      .update(stay)
      .set({ checkInDate: day(0), checkoutDate: day(6) })
      .where(eq(stay.id, stayId));
    expect((await liveCode(stayId))!.code).toBe(before.code);
    expect(await codesOf(stayId)).toHaveLength(1);
  });

  it("revokes when a stay becomes a duplicate or a possible block", async () => {
    const propertyId = await aProperty({});
    const original = await aStay(propertyId);
    const later = await aStay(propertyId);
    await handle.db.update(stay).set({ duplicateOfId: original }).where(eq(stay.id, later));
    expect(await liveCode(later)).toBeUndefined();
    await handle.db.update(stay).set({ mayBeBlock: true }).where(eq(stay.id, original));
    expect(await liveCode(original)).toBeUndefined();
  });
});

describe("distritos and zones (FR-008)", () => {
  it("creates codes for current and future stays when a property gets its distrito", async () => {
    const propertyId = await aProperty({ districtCode: null });
    const current = await aStay(propertyId);
    const future = await aStay(propertyId, { checkInDate: day(10), checkoutDate: day(12) });
    const past = await aStay(propertyId, { checkInDate: day(-9), checkoutDate: day(-2) });
    expect(await liveCode(current)).toBeUndefined();
    await handle.db
      .update(property)
      .set({ districtCode: "21007" })
      .where(eq(property.id, propertyId));
    expect(await liveCode(current)).toBeDefined();
    expect(await liveCode(future)).toBeDefined();
    expect(await liveCode(past)).toBeUndefined();
  });

  it("creates codes when a distrito joins a zone, and revokes none when it moves", async () => {
    const propertyId = await aProperty({ districtCode: "21011" });
    const current = await aStay(propertyId);
    expect(await liveCode(current)).toBeUndefined();
    await handle.db.insert(zoneDistrict).values({ districtCode: "21011", zoneId: laFortuna });
    const code = (await liveCode(current))!;
    expect(code.code.startsWith("LF-")).toBe(true);

    const [other] = await handle.db
      .insert(zone)
      .values({ slug: `test-${randomUUID().slice(0, 8)}`, name: "Prueba", codePrefix: "PZ" })
      .returning({ id: zone.id });
    await handle.db
      .update(zoneDistrict)
      .set({ zoneId: other!.id })
      .where(eq(zoneDistrict.districtCode, "21011"));
    expect((await liveCode(current))!.code).toBe(code.code);
    await handle.db
      .update(property)
      .set({ districtCode: "10201" })
      .where(eq(property.id, propertyId));
    expect((await liveCode(current))!.code).toBe(code.code);
  });
});

describe("benefit_code_guard (research R3)", () => {
  it("refuses identity changes and a second revocation, and bounds the extension", async () => {
    const stayId = await aStay(await aProperty({}), { checkoutDate: day(3) });
    const code = (await liveCode(stayId))!;
    await expectDbError(
      handle.db
        .update(benefitCode)
        .set({ code: "LF-2222-2222" })
        .where(eq(benefitCode.id, code.id)),
      /identity is immutable/,
    );
    await expectDbError(
      handle.db
        .update(benefitCode)
        .set({ stayId: randomUUID() })
        .where(eq(benefitCode.id, code.id)),
      /identity is immutable|foreign key/,
    );
    for (const bad of [day(3), day(2), day(34)]) {
      await expectDbError(
        handle.db
          .update(benefitCode)
          .set({ extendedUntil: bad })
          .where(eq(benefitCode.id, code.id)),
        /extension_out_of_range/,
      );
    }
    for (const good of [day(4), day(33), null]) {
      await handle.db
        .update(benefitCode)
        .set({ extendedUntil: good })
        .where(eq(benefitCode.id, code.id));
    }
    await handle.db.update(stay).set({ status: "cancelled" }).where(eq(stay.id, stayId));
    await expectDbError(
      handle.db
        .update(benefitCode)
        .set({ revokedAt: new Date() })
        .where(eq(benefitCode.id, code.id)),
      /revocation is final/,
    );
    await expectDbError(
      handle.db
        .update(benefitCode)
        .set({ extendedUntil: day(5) })
        .where(eq(benefitCode.id, code.id)),
      /code_revoked/,
    );
  });
});

describe("benefit_code RLS (AC-SEC-002)", () => {
  it("lets members read, owners extend, and nobody else write", async () => {
    const stayId = await aStay(await aProperty({}), { checkoutDate: day(3) });
    const code = (await liveCode(stayId))!;

    const seen = await withRlsContext(handle.db, { userId: agent, workspaceId: ws }, (tx) =>
      tx.select().from(benefitCode).where(eq(benefitCode.id, code.id)),
    );
    expect(seen).toHaveLength(1);
    const agentUpdate = await withRlsContext(handle.db, { userId: agent, workspaceId: ws }, (tx) =>
      tx
        .update(benefitCode)
        .set({ extendedUntil: day(10) })
        .where(eq(benefitCode.id, code.id))
        .returning({ id: benefitCode.id }),
    );
    expect(agentUpdate).toHaveLength(0);

    const ownerUpdate = await withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
      tx
        .update(benefitCode)
        .set({ extendedUntil: day(10) })
        .where(eq(benefitCode.id, code.id))
        .returning({ id: benefitCode.id }),
    );
    expect(ownerUpdate).toHaveLength(1);

    await expectDbError(
      withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
        tx.update(benefitCode).set({ revokedAt: new Date() }).where(eq(benefitCode.id, code.id)),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
        tx.insert(benefitCode).values({
          workspaceId: ws,
          stayId,
          zoneId: laFortuna,
          code: "LF-2222-2223",
        }),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
        tx.execute(sql`SELECT benefit_code_ensure(${stayId}::uuid)`),
      ),
      /permission denied/,
    );

    const outside = await withRlsContext(
      handle.db,
      { userId: outsider, workspaceId: otherWs },
      (tx) => tx.select().from(benefitCode).where(eq(benefitCode.id, code.id)),
    );
    expect(outside).toHaveLength(0);
  });

  it("creates codes for stays written by a request, as guidesk_app", async () => {
    const propertyId = await aProperty({});
    const created = await withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
      tx
        .insert(stay)
        .values({
          workspaceId: ws,
          propertyId,
          source: "manual",
          checkInDate: day(0),
          checkoutDate: day(2),
          channel: "Directo",
        })
        .returning({ id: stay.id }),
    );
    expect(await liveCode(created[0]!.id)).toBeDefined();
    await withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
      tx.update(stay).set({ status: "cancelled" }).where(eq(stay.id, created[0]!.id)),
    );
    expect(await liveCode(created[0]!.id)).toBeUndefined();
  });
});
