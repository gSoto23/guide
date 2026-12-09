import { randomBytes, randomUUID } from "node:crypto";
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
 * Migration 0041 (spec 025 T083, AC-SEC-004): a database migrated to 0040 holds one row for each
 * value the migration maps (data-model §1); after 0041 each row is mapped or deleted, a confirmed
 * service request that had a payment order stays confirmed, every table (§2) and column (§3) of
 * the removed features is gone, no PMS credential ciphertext or payout row remains, and members can
 * no longer write messages or update conversations (§4). It runs its own container because it
 * needs a database stopped at 0040. Fictional data only.
 */
const MIGRATION_TAG = "0041_simplification";

const DROPPED_TABLES = [
  "copilot_run",
  "conversation_presence",
  "assistant_suggestion_dismissal",
  "agent_draft",
  "chat_held_notice",
  "experience",
  "experience_destination",
  "experience_partner_reference",
  "experience_refresh",
  "experience_click_daily",
  "explore_open_daily",
  "explore_settings",
  "payment_refund",
  "payment_order",
  "payment_event",
  "payout_account",
  "pms_connection",
];

const DROPPED_COLUMNS: Record<string, string[]> = {
  agent_trace: [
    "copilot_run_id",
    "autonomy",
    "autonomy_source",
    "quiet_hours",
    "property_instruction_version_id",
    "sent_by",
    "edited",
  ],
  conversation: ["done_at", "done_by", "taken_over_by", "taken_over_at"],
  assistant_settings: [
    "property_id",
    "autonomy",
    "quiet_enabled",
    "quiet_start",
    "quiet_end",
    "own_groups",
  ],
  assistant_instruction_version: ["property_id"],
  chat_message: ["author_user_id"],
  workspace: ["platform_fee_bps"],
  property: [
    "source_provider",
    "pms_connection_id",
    "external_id",
    "pms_status",
    "duplicated_from_id",
  ],
  stay: ["pms_connection_id"],
  import_run: ["pms_connection_id"],
  import_item: ["external_id"],
  restricted_value: ["source_field"],
};

const owner = `owner-${randomUUID()}`;
const credential = randomBytes(48);
const payoutAccountRef = `acct-${randomUUID()}`;
const id = {
  workspace: randomUUID(),
  dataKey: randomUUID(),
  pmsConnection: randomUUID(),
  property: randomUUID(),
  pmsProperty: randomUUID(),
  duplicateProperty: randomUUID(),
  pmsListing: randomUUID(),
  duplicateListing: randomUUID(),
  pmsStay: randomUUID(),
  manualStay: randomUUID(),
  pmsImport: randomUUID(),
  pmsImportItem: randomUUID(),
  csvImport: randomUUID(),
  restrictedValue: randomUUID(),
  guide: randomUUID(),
  guideSection: randomUUID(),
  guideItem: randomUUID(),
  workspaceInstructions: randomUUID(),
  propertyInstructions: randomUUID(),
  workspaceSettings: randomUUID(),
  propertySettings: randomUUID(),
  assistantTest: randomUUID(),
  copilotRun: randomUUID(),
  draftConversation: randomUUID(),
  takenOverConversation: randomUUID(),
  doneConversation: randomUUID(),
  guestMessage: randomUUID(),
  hostMessage: randomUUID(),
  copilotTrace: randomUUID(),
  draftTrace: randomUUID(),
  takenOverTrace: randomUUID(),
  testTrace: randomUUID(),
  extra: randomUUID(),
  serviceRequest: randomUUID(),
  paymentOrder: randomUUID(),
  paymentRefund: randomUUID(),
  exploreSettings: randomUUID(),
};

let container: StartedPostgreSqlContainer;
let handle: DbHandle;
let folder: string;
const before = {
  tables: [] as string[],
  columns: [] as string[],
  credentialPlaces: [] as string[],
  payoutPlaces: [] as string[],
  memberInsertsMessages: false,
  memberUpdatesConversations: false,
};

async function rows<T extends QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await handle.pool.query<T>(text, values)).rows;
}

async function exec(text: string, values: unknown[] = []): Promise<void> {
  await handle.pool.query(text, values);
}

async function existingTables(): Promise<string[]> {
  const found = await rows<{ name: string }>(
    `SELECT name FROM unnest($1::text[]) AS name WHERE to_regclass('public.' || name) IS NOT NULL`,
    [DROPPED_TABLES],
  );
  return found.map((row) => row.name).sort();
}

async function existingColumns(): Promise<string[]> {
  const found = await rows<{ place: string }>(
    `SELECT table_name || '.' || column_name AS place
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [Object.keys(DROPPED_COLUMNS)],
  );
  const dropped = new Set(
    Object.entries(DROPPED_COLUMNS).flatMap(([table, columns]) =>
      columns.map((c) => `${table}.${c}`),
    ),
  );
  return found
    .map((row) => row.place)
    .filter((place) => dropped.has(place))
    .sort();
}

/** Every base-table column of the given type that holds the value, as `table.column`. */
async function placesHolding(
  dataType: "bytea" | "text",
  value: Buffer | string,
): Promise<string[]> {
  const columns = await rows<{ query: string; place: string }>(
    `SELECT format('SELECT count(*)::int AS n FROM %I.%I WHERE %I = $1', c.table_schema, c.table_name, c.column_name) AS query,
            c.table_name || '.' || c.column_name AS place
       FROM information_schema.columns c
       JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.data_type = $1`,
    [dataType],
  );
  const places: string[] = [];
  for (const column of columns) {
    const [row] = await rows<{ n: number }>(column.query, [value]);
    if (row && row.n > 0) places.push(column.place);
  }
  return places.sort();
}

async function memberPrivileges(): Promise<{
  insertsMessages: boolean;
  updatesConversations: boolean;
}> {
  const [row] = await rows<{ inserts_messages: boolean; updates_conversations: boolean }>(
    `SELECT has_table_privilege('guidesk_app', 'chat_message', 'INSERT') AS inserts_messages,
            has_table_privilege('guidesk_app', 'conversation', 'UPDATE')
              OR has_any_column_privilege('guidesk_app', 'conversation', 'UPDATE') AS updates_conversations`,
  );
  return {
    insertsMessages: row!.inserts_messages,
    updatesConversations: row!.updates_conversations,
  };
}

/** A copy of the migrations folder that stops at 0040. */
async function migrationsUpTo0040(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "guidesk-migrations-0040-"));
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

/** One row for each value data-model §1 maps, inserted as the owner at 0040. */
async function seed(): Promise<void> {
  await exec(`INSERT INTO "user" (id, name, email) VALUES ($1, 'Marta Ensayo', $2)`, [
    owner,
    `${owner}@example.com`,
  ]);
  await exec(
    `INSERT INTO workspace (id, name, created_by, platform_fee_bps)
     VALUES ($1, 'Hospedajes Ensayo', $2, 1000)`,
    [id.workspace, owner],
  );
  await exec(
    `INSERT INTO workspace_data_key (id, workspace_id, wrapped_key, kms_key_id)
     VALUES ($1, $2, $3, 'local')`,
    [id.dataKey, id.workspace, randomBytes(60)],
  );
  await exec(
    `INSERT INTO pms_connection
       (id, workspace_id, provider, external_account_id, account_label, credential_ciphertext,
        data_key_id, connected_by)
     VALUES ($1, $2, 'beds24', 'cuenta-ensayo', 'Cuenta Ensayo', $3, $4, $5)`,
    [id.pmsConnection, id.workspace, credential, id.dataKey, owner],
  );
  // Properties: a manual one that holds the rest, one imported from the PMS, and a duplicate.
  await exec(
    `INSERT INTO property (id, workspace_id, name, guide_languages, setup_status, source, created_by)
     VALUES ($1, $2, 'Casa Colibrí', ARRAY['es'], 'ready', 'manual', $3)`,
    [id.property, id.workspace, owner],
  );
  await exec(
    `INSERT INTO property
       (id, workspace_id, name, guide_languages, setup_status, source, source_provider,
        pms_connection_id, external_id, pms_status, created_by)
     VALUES ($1, $2, 'Casa Tucán', ARRAY['es'], 'ready', 'pms', 'beds24', $3, 'listing-ensayo-1',
             'linked', $4)`,
    [id.pmsProperty, id.workspace, id.pmsConnection, owner],
  );
  await exec(
    `INSERT INTO property
       (id, workspace_id, name, guide_languages, setup_status, source, duplicated_from_id, created_by)
     VALUES ($1, $2, 'Casa Colibrí (copia)', ARRAY['es'], 'needs_details', 'duplicate', $3, $4)`,
    [id.duplicateProperty, id.workspace, id.property, owner],
  );
  await exec(
    `INSERT INTO listing_content (id, workspace_id, property_id, kind, body, source)
     VALUES ($1, $3, $4, 'title', 'Casa con vista al mar', 'pms'),
            ($2, $3, $4, 'description', 'A dos cuadras de la playa.', 'duplicate')`,
    [id.pmsListing, id.duplicateListing, id.workspace, id.property],
  );
  await exec(
    `INSERT INTO stay
       (id, workspace_id, property_id, source, pms_connection_id, external_uid, check_in_date,
        checkout_date, channel, guest_name, guest_details_source)
     VALUES ($1, $2, $3, 'pms', $4, 'uid-ensayo-1', '2026-12-10', '2026-12-14', 'Beds24',
             'Lucía Ensayo', 'pms')`,
    [id.pmsStay, id.workspace, id.property, id.pmsConnection],
  );
  await exec(
    `INSERT INTO stay (id, workspace_id, property_id, source, check_in_date, checkout_date, channel)
     VALUES ($1, $2, $3, 'manual', '2026-12-20', '2026-12-23', 'Directo')`,
    [id.manualStay, id.workspace, id.property],
  );
  await exec(
    `INSERT INTO import_run
       (id, workspace_id, kind, pms_connection_id, status, total, processed, created, started_by)
     VALUES ($1, $2, 'pms', $3, 'completed', 1, 1, 1, $4)`,
    [id.pmsImport, id.workspace, id.pmsConnection, owner],
  );
  await exec(
    `INSERT INTO import_item (id, workspace_id, import_run_id, external_id, label, outcome, property_id)
     VALUES ($1, $2, $3, 'listing-ensayo-1', 'Casa Tucán', 'created', $4)`,
    [id.pmsImportItem, id.workspace, id.pmsImport, id.pmsProperty],
  );
  await exec(
    `INSERT INTO import_run (id, workspace_id, kind, status, started_by)
     VALUES ($1, $2, 'csv', 'completed', $3)`,
    [id.csvImport, id.workspace, owner],
  );
  await exec(
    `INSERT INTO restricted_value (id, workspace_id, property_id, kind, label, source, source_field)
     VALUES ($1, $2, $3, 'door_code', 'Puerta principal', 'pms', 'door_code')`,
    [id.restrictedValue, id.workspace, id.property],
  );
  await exec(`INSERT INTO guide (id, workspace_id, property_id) VALUES ($1, $2, $3)`, [
    id.guide,
    id.workspace,
    id.property,
  ]);
  await exec(
    `INSERT INTO guide_section (id, workspace_id, guide_id, kind, position)
     VALUES ($1, $2, $3, 'arrival', 0)`,
    [id.guideSection, id.workspace, id.guide],
  );
  await exec(
    `INSERT INTO guide_item (id, workspace_id, section_id, kind, position, source, source_language)
     VALUES ($1, $2, $3, 'text', 0, 'pms', 'es')`,
    [id.guideItem, id.workspace, id.guideSection],
  );
  // Assistant: workspace and property instructions and settings, a test, and a copilot run.
  await exec(
    `INSERT INTO assistant_instruction_version (id, workspace_id, property_id, text, created_by)
     VALUES ($1, $3, NULL, 'Responde con calidez.', $5),
            ($2, $3, $4, 'Menciona la piscina.', $5)`,
    [id.workspaceInstructions, id.propertyInstructions, id.workspace, id.property, owner],
  );
  await exec(
    `INSERT INTO assistant_settings (id, workspace_id, property_id, instruction_version_id, own_groups)
     VALUES ($1, $3, NULL, $5, '{}'),
            ($2, $3, $4, $6, ARRAY['tone'])`,
    [
      id.workspaceSettings,
      id.propertySettings,
      id.workspace,
      id.property,
      id.workspaceInstructions,
      id.propertyInstructions,
    ],
  );
  await exec(
    `INSERT INTO assistant_test (id, workspace_id, property_id, created_by, question, status, outcome)
     VALUES ($1, $2, $3, $4, '¿Hay wifi?', 'done', 'draft')`,
    [id.assistantTest, id.workspace, id.property, owner],
  );
  await exec(
    `INSERT INTO copilot_run (id, workspace_id, property_id, created_by, message, booking_status, status)
     VALUES ($1, $2, $3, $4, '¿Puedo llegar temprano?', 'inquiry', 'done')`,
    [id.copilotRun, id.workspace, id.property, owner],
  );
  // Conversations: waiting on a draft, taken over, and done.
  await exec(
    `INSERT INTO conversation
       (id, workspace_id, property_id, cookie_hash, status, needs_host_reason, language)
     VALUES ($1, $2, $3, $4, 'needs_host', 'draft_ready', 'es')`,
    [id.draftConversation, id.workspace, id.property, randomBytes(32).toString("hex")],
  );
  await exec(
    `INSERT INTO conversation
       (id, workspace_id, property_id, cookie_hash, status, needs_host_reason, language,
        taken_over_by, taken_over_at)
     VALUES ($1, $2, $3, $4, 'needs_host', 'taken_over', 'es', $5, now())`,
    [id.takenOverConversation, id.workspace, id.property, randomBytes(32).toString("hex"), owner],
  );
  await exec(
    `INSERT INTO conversation
       (id, workspace_id, property_id, stay_id, cookie_hash, status, language, done_at, done_by)
     VALUES ($1, $2, $3, $4, $5, 'done', 'es', now(), $6)`,
    [
      id.doneConversation,
      id.workspace,
      id.property,
      id.manualStay,
      randomBytes(32).toString("hex"),
      owner,
    ],
  );
  await exec(
    `INSERT INTO chat_message (id, workspace_id, conversation_id, seq, author, body, author_user_id)
     VALUES ($1, $3, $4, 1, 'guest', '¿A qué hora es la entrada?', NULL),
            ($2, $3, $4, 2, 'host', 'A las tres de la tarde.', $5)`,
    [id.guestMessage, id.hostMessage, id.workspace, id.doneConversation, owner],
  );
  await exec(
    `INSERT INTO agent_trace (id, workspace_id, copilot_run_id, decision, autonomy)
     VALUES ($1, $2, $3, 'drafted', 'draft')`,
    [id.copilotTrace, id.workspace, id.copilotRun],
  );
  await exec(
    `INSERT INTO agent_trace
       (id, workspace_id, conversation_id, decision, reason, autonomy,
        workspace_instruction_version_id, property_instruction_version_id)
     VALUES ($1, $2, $3, 'drafted', 'draft_ready', 'draft', $4, $5)`,
    [
      id.draftTrace,
      id.workspace,
      id.draftConversation,
      id.workspaceInstructions,
      id.propertyInstructions,
    ],
  );
  await exec(
    `INSERT INTO agent_trace
       (id, workspace_id, conversation_id, decision, reason, autonomy, quiet_hours, sent_by, edited)
     VALUES ($1, $2, $3, 'held', 'taken_over', 'auto', true, $4, true)`,
    [id.takenOverTrace, id.workspace, id.takenOverConversation, owner],
  );
  await exec(
    `INSERT INTO agent_trace (id, workspace_id, assistant_test_id, decision, autonomy)
     VALUES ($1, $2, $3, 'answered', 'auto')`,
    [id.testTrace, id.workspace, id.assistantTest],
  );
  // Payments: a confirmed request paid and partly refunded, and the host's payout account.
  await exec(
    `INSERT INTO extra (id, workspace_id, property_id, source_language, name, price, currency)
     VALUES ($1, $2, $3, 'es', '{"es": "Desayuno típico"}', 15, 'USD')`,
    [id.extra, id.workspace, id.property],
  );
  await exec(
    `INSERT INTO service_request
       (id, workspace_id, property_id, stay_id, extra_id, extra_name, source_language, price,
        currency, status, answered_by, answered_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, '{"es": "Desayuno típico"}', 'es', 15, 'USD', 'confirmed', $6,
             now(), now() + interval '1 day')`,
    [id.serviceRequest, id.workspace, id.property, id.manualStay, id.extra, owner],
  );
  await exec(
    `INSERT INTO payout_account (workspace_id, provider, provider_account_id, status)
     VALUES ($1, 'simulated', $2, 'active')`,
    [id.workspace, payoutAccountRef],
  );
  await exec(
    `INSERT INTO payment_order
       (id, workspace_id, property_id, stay_id, service_request_id, provider, provider_reference,
        status, currency, amount_minor, platform_fee_bps, platform_fee_minor, refunded_minor,
        expires_at, paid_at)
     VALUES ($1, $2, $3, $4, $5, 'simulated', $6, 'partially_refunded', 'USD', 1500, 1000, 150, 500,
             now() + interval '1 hour', now())`,
    [
      id.paymentOrder,
      id.workspace,
      id.property,
      id.manualStay,
      id.serviceRequest,
      `ref-${randomUUID()}`,
    ],
  );
  await exec(
    `INSERT INTO payment_refund (id, workspace_id, order_id, amount_minor, status, requested_by)
     VALUES ($1, $2, $3, 500, 'succeeded', $4)`,
    [id.paymentRefund, id.workspace, id.paymentOrder, owner],
  );
  await exec(
    `INSERT INTO payment_event (provider, event_id, type, order_id)
     VALUES ('simulated', $1, 'payment.paid', $2)`,
    [`evt-${randomUUID()}`, id.paymentOrder],
  );
  await exec(`INSERT INTO explore_settings (id, workspace_id) VALUES ($1, $2)`, [
    id.exploreSettings,
    id.workspace,
  ]);
}

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16.16-alpine")
    .withDatabase("guidesk")
    .withUsername("guidesk")
    .withPassword("guidesk_test_only")
    .start();
  const url = await createOwnerRole(container.getConnectionUri());
  folder = await migrationsUpTo0040();
  handle = createDb(url, { max: 1 });
  await migrate(handle.db, { migrationsFolder: folder });
  await seed();
  before.tables = await existingTables();
  before.columns = await existingColumns();
  before.credentialPlaces = await placesHolding("bytea", credential);
  before.payoutPlaces = await placesHolding("text", payoutAccountRef);
  const privileges = await memberPrivileges();
  before.memberInsertsMessages = privileges.insertsMessages;
  before.memberUpdatesConversations = privileges.updatesConversations;
  // The real folder: the migrator applies only what is newer than 0040.
  await runMigrations(url);
}, 300_000);

afterAll(async () => {
  await handle?.pool.end();
  await container?.stop();
  if (folder) await rm(folder, { recursive: true, force: true });
});

describe("migration 0041 (spec 025 simplification)", () => {
  it("deletes copilot traces and maps the removed trace reasons and decisions", async () => {
    const traces = await rows<{ id: string; decision: string; reason: string | null }>(
      `SELECT id, decision, reason FROM agent_trace WHERE workspace_id = $1`,
      [id.workspace],
    );
    const byId = new Map(traces.map((row) => [row.id, row]));
    expect(byId.has(id.copilotTrace)).toBe(false);
    expect(byId.get(id.draftTrace)).toMatchObject({ decision: "held", reason: "not_confident" });
    expect(byId.get(id.takenOverTrace)).toMatchObject({
      decision: "held",
      reason: "not_confident",
    });
    expect(byId.get(id.testTrace)).toMatchObject({ decision: "answered", reason: null });
  });

  it("maps conversation reasons and done conversations, and deletes host messages", async () => {
    const conversations = await rows<{ id: string; status: string; reason: string | null }>(
      `SELECT id, status, needs_host_reason AS reason FROM conversation WHERE workspace_id = $1`,
      [id.workspace],
    );
    const byId = new Map(conversations.map((row) => [row.id, row]));
    expect(byId.get(id.draftConversation)).toMatchObject({
      status: "needs_host",
      reason: "not_confident",
    });
    expect(byId.get(id.takenOverConversation)).toMatchObject({
      status: "needs_host",
      reason: "not_confident",
    });
    expect(byId.get(id.doneConversation)).toMatchObject({ status: "open", reason: null });

    const messages = await rows<{ id: string; author: string }>(
      `SELECT id, author FROM chat_message WHERE conversation_id = $1`,
      [id.doneConversation],
    );
    expect(messages).toEqual([{ id: id.guestMessage, author: "guest" }]);
  });

  it("keeps the workspace assistant settings and instructions and deletes the property ones", async () => {
    const settings = await rows<{ id: string; instruction_version_id: string | null }>(
      `SELECT id, instruction_version_id FROM assistant_settings WHERE workspace_id = $1`,
      [id.workspace],
    );
    expect(settings).toEqual([
      { id: id.workspaceSettings, instruction_version_id: id.workspaceInstructions },
    ]);
    const versions = await rows<{ id: string }>(
      `SELECT id FROM assistant_instruction_version WHERE workspace_id = $1`,
      [id.workspace],
    );
    expect(versions).toEqual([{ id: id.workspaceInstructions }]);
    const [test] = await rows<{ outcome: string }>(
      `SELECT outcome FROM assistant_test WHERE id = $1`,
      [id.assistantTest],
    );
    expect(test).toEqual({ outcome: "held" });
  });

  it("maps the PMS and duplicate sources to the closest source each table keeps", async () => {
    const properties = await rows<{ id: string; source: string }>(
      `SELECT id, source FROM property WHERE workspace_id = $1`,
      [id.workspace],
    );
    expect(new Map(properties.map((row) => [row.id, row.source]))).toEqual(
      new Map([
        [id.property, "manual"],
        [id.pmsProperty, "manual"],
        [id.duplicateProperty, "manual"],
      ]),
    );
    const listings = await rows<{ id: string; source: string }>(
      `SELECT id, source FROM listing_content WHERE property_id = $1`,
      [id.property],
    );
    expect(new Map(listings.map((row) => [row.id, row.source]))).toEqual(
      new Map([
        [id.pmsListing, "listing_text"],
        [id.duplicateListing, "listing_text"],
      ]),
    );
    const [pmsStay] = await rows<{
      source: string;
      guest_details_source: string | null;
      external_uid: string | null;
      guest_name: string | null;
    }>(`SELECT source, guest_details_source, external_uid, guest_name FROM stay WHERE id = $1`, [
      id.pmsStay,
    ]);
    expect(pmsStay).toEqual({
      source: "manual",
      guest_details_source: "host",
      external_uid: "uid-ensayo-1",
      guest_name: "Lucía Ensayo",
    });
    const [restricted] = await rows<{ source: string }>(
      `SELECT source FROM restricted_value WHERE id = $1`,
      [id.restrictedValue],
    );
    expect(restricted).toEqual({ source: "host" });
    const [item] = await rows<{ source: string }>(`SELECT source FROM guide_item WHERE id = $1`, [
      id.guideItem,
    ]);
    expect(item).toEqual({ source: "listing" });
  });

  it("deletes the PMS import run and its items and keeps the CSV run", async () => {
    const runs = await rows<{ id: string; kind: string }>(
      `SELECT id, kind FROM import_run WHERE workspace_id = $1`,
      [id.workspace],
    );
    expect(runs).toEqual([{ id: id.csvImport, kind: "csv" }]);
    const items = await rows<{ id: string }>(`SELECT id FROM import_item WHERE workspace_id = $1`, [
      id.workspace,
    ]);
    expect(items).toEqual([]);
  });

  it("keeps a confirmed service request that had a payment order confirmed", async () => {
    const requests = await rows<{ id: string; status: string; price: string }>(
      `SELECT id, status, price FROM service_request WHERE workspace_id = $1`,
      [id.workspace],
    );
    expect(requests).toEqual([{ id: id.serviceRequest, status: "confirmed", price: "15.00" }]);
    const [workspace] = await rows<{ name: string }>(`SELECT name FROM workspace WHERE id = $1`, [
      id.workspace,
    ]);
    expect(workspace).toEqual({ name: "Hospedajes Ensayo" });
  });

  it("drops every table and column of the removed features", async () => {
    expect(before.tables).toEqual([...DROPPED_TABLES].sort());
    expect(before.columns).toHaveLength(Object.values(DROPPED_COLUMNS).flat().length);
    expect(await existingTables()).toEqual([]);
    expect(await existingColumns()).toEqual([]);
  });

  it("leaves no PMS credential ciphertext or payout row anywhere", async () => {
    expect(before.credentialPlaces).toContain("pms_connection.credential_ciphertext");
    expect(before.payoutPlaces).toContain("payout_account.provider_account_id");
    expect(await placesHolding("bytea", credential)).toEqual([]);
    expect(await placesHolding("text", payoutAccountRef)).toEqual([]);
  });

  it("drops the presence function and its triggers and keeps assistant_scope_matches", async () => {
    const functions = await rows<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN ('conversation_presence_matches', 'assistant_scope_matches')`,
    );
    expect(functions.map((row) => row.proname)).toEqual(["assistant_scope_matches"]);
    const triggers = await rows<{ tgname: string }>(
      `SELECT tgname FROM pg_trigger
        WHERE NOT tgisinternal
          AND tgname IN ('assistant_settings_matches_property',
                         'assistant_instruction_version_matches_property',
                         'assistant_test_matches_property')`,
    );
    expect(triggers.map((row) => row.tgname)).toEqual(["assistant_test_matches_property"]);
  });

  it("revokes member inserts on chat_message and updates on conversation", async () => {
    expect(before.memberInsertsMessages).toBe(true);
    expect(before.memberUpdatesConversations).toBe(true);
    expect(await memberPrivileges()).toEqual({
      insertsMessages: false,
      updatesConversations: false,
    });
  });
});
