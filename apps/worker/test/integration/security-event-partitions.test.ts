import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type DbHandle } from "@guidesk/db";
import {
  PARTITION_MONTHS_AHEAD,
  runSecurityEventPartitions,
} from "../../src/jobs/security-event-partitions.js";

/**
 * Audit finding SCL-B-20: `security_event` stays partitioned ahead. Migration 0042 creates the first
 * quarter of 2027, and the monthly job creates this month's partition and the next three. Each test
 * uses far-future months of its own, so the shared database's other partitions are untouched.
 */
let handle: DbHandle;

beforeAll(() => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
});

afterAll(async () => {
  await handle.pool.end();
});

async function partitionExists(name: string): Promise<boolean> {
  const result = await handle.db.execute<{ present: boolean }>(
    sql`SELECT to_regclass(${name}) IS NOT NULL AS present`,
  );
  return result.rows[0]?.present ?? false;
}

/** The partition that holds a row, read from the row's table OID. */
async function partitionOf(id: string): Promise<string | undefined> {
  const result = await handle.db.execute<{ partition: string }>(
    sql`SELECT tableoid::regclass::text AS partition FROM security_event WHERE id = ${id}`,
  );
  return result.rows[0]?.partition;
}

describe("security_event partitions (SCL-B-20)", () => {
  it("has the first quarter of 2027 from migration 0042", async () => {
    for (const month of ["01", "02", "03"]) {
      expect(await partitionExists(`security_event_y2027m${month}`)).toBe(true);
    }
  });

  it("creates this month's partition and the next three, and repeats safely", async () => {
    const now = () => new Date("2031-11-20T10:00:00Z");
    const first = await runSecurityEventPartitions({ db: handle.db, now });
    expect(PARTITION_MONTHS_AHEAD).toBe(3);
    expect(first.created).toEqual([
      "security_event_y2031m11",
      "security_event_y2031m12",
      "security_event_y2032m01",
      "security_event_y2032m02",
    ]);
    expect(first.failed).toEqual([]);
    for (const name of first.created) expect(await partitionExists(name)).toBe(true);
    const second = await runSecurityEventPartitions({ db: handle.db, now });
    expect(second.created).toEqual([]);
  });

  it("routes a month's events to its partition, not to the default", async () => {
    await runSecurityEventPartitions({
      db: handle.db,
      now: () => new Date("2033-05-01T00:00:00Z"),
    });
    const id = randomUUID();
    await handle.db.execute(sql`
      INSERT INTO security_event (id, type, outcome, occurred_at, metadata)
      VALUES (${id}, 'test.partition', 'success', '2033-07-15T12:00:00Z', '{}'::jsonb)
    `);
    expect(await partitionOf(id)).toBe("security_event_y2033m07");
  });

  it("counts rows that landed in the default partition", async () => {
    const before = await runSecurityEventPartitions({ db: handle.db });
    const id = randomUUID();
    // 2040 has no partition, so this row lands in the default partition. The append-only trigger
    // keeps it there for good, so no other test may create 2040-01's partition.
    await handle.db.execute(sql`
      INSERT INTO security_event (id, type, outcome, occurred_at, metadata)
      VALUES (${id}, 'test.partition', 'success', '2040-01-10T00:00:00Z', '{}'::jsonb)
    `);
    expect(await partitionOf(id)).toBe("security_event_default");
    const after = await runSecurityEventPartitions({ db: handle.db });
    expect(after.defaultRows).toBe(before.defaultRows + 1);
  });

  it("still creates the later months when one month fails (auditor SHOULD on #69)", async () => {
    // A row of 2045-02 in the default partition: that month's partition can no longer be
    // created. The row stays for good (append-only), so no other test may use 2045-02.
    await handle.db.execute(sql`
      INSERT INTO security_event (id, type, outcome, occurred_at, metadata)
      VALUES (${randomUUID()}, 'test.partition', 'success', '2045-02-10T00:00:00Z', '{}'::jsonb)
    `);
    const result = await runSecurityEventPartitions({
      db: handle.db,
      now: () => new Date("2045-01-15T00:00:00Z"),
    });
    expect(result.failed).toEqual(["security_event_y2045m02"]);
    expect(result.created).toEqual([
      "security_event_y2045m01",
      "security_event_y2045m03",
      "security_event_y2045m04",
    ]);
    for (const name of result.created) expect(await partitionExists(name)).toBe(true);
    expect(result.defaultRows).toBeGreaterThan(0);
  });
});
