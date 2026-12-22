import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { QueryResultRow } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createDb,
  createOwnerRole,
  MIGRATIONS_FOLDER,
  runMigrations,
  type DbHandle,
} from "../../src/index.js";

/**
 * Migration 0071 (spec 039 FR-003, FR-006, research R2): a database stopped at 0070 holds a real
 * and a demo account with a house each, a real and a demo zone with the same circle, and a real and
 * a demo business at the same pin, the demo one taking bookings with no number. After 0071 every row
 * is kept, the four places share the zone their pin gives, the demo business's bookings are off, a
 * business needs a number to take bookings, and no demo column, mark or function is left. It runs
 * its own container because it needs a database stopped at 0070. Fictional data only.
 */
const MIGRATION_TAG = "0071_no_demo";
const PIN = { latitude: 10.4755, longitude: -84.6185 };
const owner = `owner-${randomUUID()}`;
const ws = { real: randomUUID(), demo: randomUUID() };
const houses = { real: randomUUID(), demo: randomUUID() };
const businesses = { real: randomUUID(), demo: randomUUID() };

let container: StartedPostgreSqlContainer;
let handle: DbHandle;
let folder: string;

async function rows<T extends QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await handle.pool.query<T>(text, values)).rows;
}

async function exec(text: string, values: unknown[] = []): Promise<void> {
  await handle.pool.query(text, values);
}

async function migrationsUpTo0070(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "guidesk-migrations-0070-"));
  await cp(MIGRATIONS_FOLDER, dir, { recursive: true });
  const journalPath = path.join(dir, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
    entries: { idx: number; tag: string }[];
  };
  const cut = journal.entries.findIndex((entry) => entry.tag === MIGRATION_TAG);
  if (cut < 0) throw new Error(`${MIGRATION_TAG} is not in the journal`);
  for (const entry of journal.entries.slice(cut)) {
    const snapshot = `${String(entry.idx).padStart(4, "0")}_snapshot.json`;
    await rm(path.join(dir, `${entry.tag}.sql`));
    await rm(path.join(dir, "meta", snapshot), { force: true });
  }
  journal.entries = journal.entries.slice(0, cut);
  await writeFile(journalPath, JSON.stringify(journal, null, 2));
  return dir;
}

async function seed(): Promise<void> {
  await exec(`INSERT INTO "user" (id, name, email) VALUES ($1, 'Marta Ensayo', $2)`, [
    owner,
    `${owner}@example.com`,
  ]);
  for (const [prefix, demo] of [
    ["TRB", false],
    ["TRA", true],
  ] as const) {
    await exec(
      `INSERT INTO zone (slug, name, code_prefix, center_latitude, center_longitude, radius_km, demo)
       VALUES ($1, $2, $3, $4, $5, 10, $6)`,
      [
        `ensayo-${prefix.toLowerCase()}`,
        `Zona ${prefix}`,
        prefix,
        PIN.latitude,
        PIN.longitude,
        demo,
      ],
    );
  }
  for (const kind of ["real", "demo"] as const) {
    await exec(`INSERT INTO workspace (id, name, created_by, demo) VALUES ($1, $2, $3, $4)`, [
      ws[kind],
      `Hospedajes Ensayo ${kind}`,
      owner,
      kind === "demo",
    ]);
    await exec(
      `INSERT INTO property (id, workspace_id, name, guide_languages, setup_status, source,
                             created_by, country, time_zone, latitude, longitude)
       VALUES ($1, $2, 'Casa Ensayo', ARRAY['es'], 'ready', 'manual', $3, 'CR',
               'America/Costa_Rica', $4, $5)`,
      [houses[kind], ws[kind], owner, PIN.latitude, PIN.longitude],
    );
    await exec(
      `INSERT INTO business (id, name, category, latitude, longitude, demo, booking_enabled)
       VALUES ($1, $2, 'food', $3, $4, $5, $5)`,
      [businesses[kind], `Soda Ensayo ${kind}`, PIN.latitude, PIN.longitude, kind === "demo"],
    );
  }
}

async function zonePrefixes(): Promise<string[]> {
  const found = await rows<{ prefix: string }>(
    `SELECT z.code_prefix AS prefix FROM property p JOIN zone z ON z.id = p.zone_id
      WHERE p.id = ANY($1::uuid[])
     UNION ALL
     SELECT z.code_prefix FROM business b JOIN zone z ON z.id = b.zone_id
      WHERE b.id = ANY($2::uuid[])`,
    [Object.values(houses), Object.values(businesses)],
  );
  return found.map((row) => row.prefix);
}

let before: string[] = [];

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16.16-alpine")
    .withDatabase("guidesk")
    .withUsername("guidesk")
    .withPassword("guidesk_test_only")
    .start();
  const url = await createOwnerRole(container.getConnectionUri());
  folder = await migrationsUpTo0070();
  handle = createDb(url, { max: 1 });
  await migrate(handle.db, { migrationsFolder: folder });
  await seed();
  before = await zonePrefixes();
  // The real folder: the migrator applies only what is newer than 0070.
  await runMigrations(url);
}, 300_000);

afterAll(async () => {
  await handle?.pool.end();
  await container?.stop();
  if (folder) await rm(folder, { recursive: true, force: true });
});

describe("migration 0071 (spec 039 one network)", () => {
  it("keeps every row and puts the places at one pin in one zone", async () => {
    // At 0070 each kind had its own zone: real places in TRB, demo places in TRA.
    expect(before.sort()).toEqual(["TRA", "TRA", "TRB", "TRB"]);
    const [counts] = await rows<{ houses: number; businesses: number; zones: number }>(
      `SELECT (SELECT count(*)::int FROM property WHERE id = ANY($1::uuid[])) AS houses,
              (SELECT count(*)::int FROM business WHERE id = ANY($2::uuid[])) AS businesses,
              (SELECT count(*)::int FROM zone WHERE slug LIKE 'ensayo-%') AS zones`,
      [Object.values(houses), Object.values(businesses)],
    );
    expect(counts).toEqual({ houses: 2, businesses: 2, zones: 2 });
    // Same distance to both centers: the lower prefix wins, as for any two zones.
    expect(await zonePrefixes()).toEqual(["TRA", "TRA", "TRA", "TRA"]);
  });

  it("turns off bookings with no number, and asks for a number from now on", async () => {
    const found = await rows<{ id: string; booking_enabled: boolean }>(
      `SELECT id, booking_enabled FROM business WHERE id = ANY($1::uuid[])`,
      [Object.values(businesses)],
    );
    expect(found.every((row) => !row.booking_enabled)).toBe(true);
    await expect(
      exec(`UPDATE business SET booking_enabled = true WHERE id = $1`, [businesses.demo]),
    ).rejects.toThrow(/business_booking_enabled/);
    await exec(
      `UPDATE business SET booking_enabled = true, booking_whatsapp = '50688880000' WHERE id = $1`,
      [businesses.demo],
    );
  });

  it("leaves no demo column, mark or function", async () => {
    const columns = await rows(
      `SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'demo'`,
    );
    expect(columns).toEqual([]);
    const functions = await rows<{ name: string; args: string }>(
      `SELECT p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND (p.proname LIKE 'demo\\_%' OR p.proname IN ('code_validation_same_kind', 'zone_for_point'))`,
    );
    expect(functions).toEqual([
      { name: "zone_for_point", args: "p_lat double precision, p_lng double precision" },
    ]);
    const triggers = await rows(
      `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal
          AND (tgname LIKE '%\\_demo\\_%' OR tgname = 'code_validation_same_kind')`,
    );
    expect(triggers).toEqual([]);
  });
});
