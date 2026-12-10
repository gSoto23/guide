import { randomUUID } from "node:crypto";
import { BENEFIT_CODE_ALPHABET, BENEFIT_CODE_PATTERN, parseBenefitCode } from "@guidesk/domain";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  benefitCode,
  createDb,
  property,
  stay,
  user,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * Spec 028 SC-002 (T014, research R5): the database draws codes uniformly from the 30-symbol
 * alphabet, and a drawn code that already exists is drawn again.
 */
let handle: DbHandle;

beforeAll(() => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("benefit_code_draw", () => {
  it("draws 100,000 codes in the format, with every symbol equally likely at each position", async () => {
    const DRAWS = 100_000;
    const result = await handle.db.execute<{ code: string }>(
      sql`SELECT benefit_code_draw('LF') AS code FROM generate_series(1, ${DRAWS})`,
    );
    const codes = result.rows.map((row) => row.code);
    expect(codes).toHaveLength(DRAWS);
    const counts = Array.from({ length: 8 }, () => new Map<string, number>());
    for (const code of codes) {
      expect(code).toMatch(BENEFIT_CODE_PATTERN);
      const random = code.slice(3).replace("-", "");
      for (let position = 0; position < 8; position++) {
        const symbol = random[position]!;
        counts[position]!.set(symbol, (counts[position]!.get(symbol) ?? 0) + 1);
      }
    }
    expect(parseBenefitCode(codes[0]!.toLowerCase(), ["LF"])).toEqual({ ok: true, code: codes[0] });
    // Chi-square, 29 degrees of freedom: 66.15 is the critical value at p = 0.0001.
    const expected = DRAWS / 30;
    for (const histogram of counts) {
      expect([...histogram.keys()].sort().join("")).toBe(BENEFIT_CODE_ALPHABET);
      const chiSquare = [...histogram.values()].reduce(
        (sum, observed) => sum + (observed - expected) ** 2 / expected,
        0,
      );
      expect(chiSquare).toBeLessThan(66.15);
    }
  });

  it("refuses a prefix that is not 2 or 3 capital letters", async () => {
    await expect(handle.db.execute(sql`SELECT benefit_code_draw('lf')`)).rejects.toThrow();
    await expect(handle.db.execute(sql`SELECT benefit_code_draw('LFXX')`)).rejects.toThrow();
  });

  it("draws again when the drawn code already exists", async () => {
    const owner = `owner-${randomUUID()}`;
    const ws = randomUUID();
    await handle.db.insert(user).values({ id: owner, name: owner, email: `${owner}@example.com` });
    await handle.db.insert(workspace).values({ id: ws, name: "Draws", createdBy: owner });
    const [prop] = await handle.db
      .insert(property)
      .values({
        workspaceId: ws,
        name: "Casa",
        guideLanguages: ["es"],
        setupStatus: "ready",
        source: "manual",
        createdBy: owner,
        country: "CR",
        latitude: 10.4755,
        longitude: -84.6185,
        timeZone: "America/Costa_Rica",
      })
      .returning({ id: property.id });
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(
      new Date(),
    );
    const next = new Date(`${today}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 3);
    const stayValues = {
      workspaceId: ws,
      propertyId: prop!.id,
      source: "manual" as const,
      checkInDate: today,
      checkoutDate: next.toISOString().slice(0, 10),
      channel: "Directo",
    };
    const [first] = await handle.db.insert(stay).values(stayValues).returning({ id: stay.id });
    const [taken] = await handle.db
      .select({ code: benefitCode.code })
      .from(benefitCode)
      .where(eq(benefitCode.stayId, first!.id));

    // Inside a transaction that is rolled back: the first draw returns the taken code.
    let drawn: string | undefined;
    const outcome = await handle.db
      .transaction(async (tx) => {
        await tx.execute(sql`CREATE TEMP SEQUENCE benefit_draws`);
        await tx.execute(
          sql.raw(`CREATE OR REPLACE FUNCTION public.benefit_code_draw(prefix text) RETURNS text
            LANGUAGE plpgsql VOLATILE AS $$
            BEGIN
              IF nextval('pg_temp.benefit_draws') = 1 THEN RETURN '${taken!.code}'; END IF;
              RETURN 'LF-3333-3333';
            END $$`),
        );
        const [second] = await tx.insert(stay).values(stayValues).returning({ id: stay.id });
        const [row] = await tx
          .select({ code: benefitCode.code })
          .from(benefitCode)
          .where(eq(benefitCode.stayId, second!.id));
        drawn = row?.code;
        tx.rollback();
      })
      .catch((error: unknown) => {
        // drizzle-orm's rollback error; its class may come from another copy of the package.
        if (error instanceof Error && error.message === "Rollback") return "rolled back";
        throw error;
      });
    expect(outcome).toBe("rolled back");
    expect(drawn).toBe("LF-3333-3333");
  });
});
