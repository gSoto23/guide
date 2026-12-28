import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuideView,
  HouseCodeSaved,
  HouseData,
  InterviewView,
  LockedFieldView,
  PropertyDetail,
} from "@guidesk/contracts";
import { publish } from "./guest-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  captureLogs,
  READY_FACTS,
  seedTeam,
  wsApi,
  type TeamWorkspace,
} from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 044 Part B (FR-B05 to FR-B08, the auditor's B3 conditions): the interview writes the house's
 * designated code fields through `POST …/house/code`. Owners and admins with a recent sign-in only
 * (anyone else gets 404); the slot is named, never a field id; a slot that holds a field is updated
 * and an empty one gets exactly one; the access method follows on the server and never replaces
 * «En persona» or «Recepción»; a door code has no slot; the Wi-Fi password keeps its visibility; the
 * value is nowhere else in the database, the jobs or the logs. «Usarlo en la llegada» puts the one
 * saved field of a kind in its empty slot. All codes are fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;

const LOCKBOX = "Q7Z4-8813";
const LOCKBOX_NEW = "Q7Z4-9924";
const GATE = "K2M5-4471";
// Synthetic Wi-Fi values, built at runtime: the secret scanner reads a literal next to a password
// slot as a password (docs/audit/phase-2.md).
const WIFI = ["RioCeleste", "5528"].join("-");
const WIFI_NEW = ["RioCeleste", "6639"].join("-");

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "housecode");
  // Several houses in one workspace, so code writes need the second factor too.
  await db.query(`UPDATE workspace SET extra_property_plan = 'pro' WHERE id = $1`, [
    team.workspaceId,
  ]);
  for (const { userId } of [team.owner, team.admin]) {
    await db.query(
      `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       VALUES ($1, 'test-key', $2, $1, 0, 'singleDevice', false)`,
      [randomUUID(), userId],
    );
    await db.query(
      `UPDATE session_assurance SET method = 'passkey', mfa_satisfied = true, strong_auth_at = now()
        WHERE user_id = $1`,
      [userId],
    );
  }
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

async function newHouse(name: string): Promise<string> {
  const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
    ...READY_FACTS,
    name,
  });
  expect(created.statusCode).toBe(201);
  return (created.json() as PropertyDetail).id;
}

const code = (propertyId: string, body: object, member = team.owner) =>
  wsApi(ctx, member, "POST", team.workspaceId, `/properties/${propertyId}/house/code`, body);
const saved = (propertyId: string, slot: string, member = team.owner) =>
  wsApi(ctx, member, "POST", team.workspaceId, `/properties/${propertyId}/house/code/saved`, {
    slot,
  });
const house = async (propertyId: string) =>
  (
    await wsApi(ctx, team.owner, "GET", team.workspaceId, `/properties/${propertyId}/house`)
  ).json() as HouseData;

async function fieldsOf(propertyId: string) {
  return (
    await db.query<{ id: string; kind: string; is_public: boolean }>(
      `SELECT id, kind, public_value IS NOT NULL AS is_public FROM restricted_value
        WHERE property_id = $1 ORDER BY created_at`,
      [propertyId],
    )
  ).rows;
}

/** Every row of every table (the encrypted values aside) and the job queue, as text. */
async function everyRowAsText(): Promise<string> {
  const tables = (
    await db.query<{ schema: string; name: string }>(
      `SELECT table_schema AS schema, table_name AS name FROM information_schema.tables
        WHERE table_type = 'BASE TABLE' AND table_schema IN ('public', 'pgboss')
          AND table_name <> 'restricted_value'`,
    )
  ).rows;
  const parts: string[] = [];
  for (const table of tables) {
    const rows = await db.query<{ row: string }>(
      `SELECT row_to_json(t)::text AS row FROM "${table.schema}"."${table.name}" t`,
    );
    parts.push(...rows.rows.map((row) => row.row));
  }
  return parts.join("\n");
}

describe("the interview's designated codes (spec 044 FR-B05)", () => {
  it("writes a keybox code to its slot, sets the access method and returns no value", async () => {
    const propertyId = await newHouse("Casa Código Caja");
    const logs = captureLogs();
    const first = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual<HouseCodeSaved>({
      slot: "lockbox_code",
      accessMethod: "keybox",
      warnings: { noteHasCode: false },
    });
    expect(first.body).not.toContain(LOCKBOX);
    const data = await house(propertyId);
    expect(data.codes.lockbox).toMatchObject({ set: true });
    expect(data.accessMethod).toBe("keybox");
    expect(data.missingCodes).toEqual([]);

    // Again: the same field changes; no second one.
    const again = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX_NEW });
    expect(again.statusCode).toBe(200);
    const fields = await fieldsOf(propertyId);
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ id: data.codes.lockbox!.fieldId, kind: "lockbox_code" });

    // A gate joins the keybox: «Portón y caja de llaves».
    const gate = await code(propertyId, { slot: "gate_code", value: GATE }, team.admin);
    expect(gate.json()).toMatchObject({ accessMethod: "gate_keybox" });

    // The log names the fields and the slot, never a value.
    const events = await db.query<{ type: string; metadata: unknown }>(
      `SELECT type, metadata FROM security_event
        WHERE workspace_id = $1 AND metadata->>'propertyId' = $2 ORDER BY occurred_at`,
      [team.workspaceId, propertyId],
    );
    expect(events.rows.map((event) => event.type)).toEqual([
      "restricted_value.added",
      "restricted_value.designated",
      "restricted_value.changed",
      "restricted_value.added",
      "restricted_value.designated",
    ]);
    logs.stop();
    for (const value of [LOCKBOX, LOCKBOX_NEW, GATE]) {
      expect(logs.text()).not.toContain(value);
      expect(JSON.stringify(events.rows)).not.toContain(value);
    }
    const everything = await everyRowAsText();
    for (const value of [LOCKBOX, LOCKBOX_NEW, GATE]) expect(everything).not.toContain(value);
  });

  it("never replaces «En persona» or «Recepción», and warns when the note holds the code", async () => {
    const propertyId = await newHouse("Casa Código Persona");
    await db.query(
      `UPDATE property SET access_method = 'in_person', check_in_note = $2 WHERE id = $1`,
      [propertyId, `La caja abre con ${GATE}.`],
    );
    const saved = await code(propertyId, { slot: "gate_code", value: GATE });
    expect(saved.json()).toEqual({
      slot: "gate_code",
      accessMethod: "in_person",
      warnings: { noteHasCode: true },
    });
    await db.query(`UPDATE property SET access_method = 'reception' WHERE id = $1`, [propertyId]);
    const lockbox = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX });
    expect(lockbox.json()).toMatchObject({ accessMethod: "reception" });
  });

  it("saves the Wi-Fi network with a private password, and keeps a public one public", async () => {
    const propertyId = await newHouse("Casa Código Wifi");
    const first = await code(propertyId, {
      slot: "wifi_password",
      value: WIFI,
      network: "CasaRio-5G",
    });
    expect(first.json()).toMatchObject({ slot: "wifi_password", accessMethod: null });
    let data = await house(propertyId);
    expect(data.wifi).toMatchObject({
      network: "CasaRio-5G",
      password: { set: true, public: false },
    });

    await db.query(
      `UPDATE restricted_value SET public_value = $2, value_ciphertext = NULL, data_key_id = NULL
        WHERE id = $1`,
      [data.wifi.password!.fieldId, WIFI],
    );
    const renamed = await code(propertyId, {
      slot: "wifi_password",
      value: WIFI_NEW,
      network: "CasaRio-2G",
    });
    expect(renamed.statusCode).toBe(200);
    data = await house(propertyId);
    expect(data.wifi).toMatchObject({
      network: "CasaRio-2G",
      password: { set: true, public: true },
    });
    expect(await fieldsOf(propertyId)).toHaveLength(1);

    // The network alone, once a password is saved.
    const networkOnly = await code(propertyId, { slot: "wifi_password", network: "CasaRio-Mesh" });
    expect(networkOnly.statusCode).toBe(200);
    expect((await house(propertyId)).wifi.network).toBe("CasaRio-Mesh");
  });

  it("refuses a door code, a field id, the network alone with no password and other slots' fields", async () => {
    const propertyId = await newHouse("Casa Código Puerta");
    for (const body of [
      { slot: "door_code", value: LOCKBOX },
      { slot: "lockbox_code", value: LOCKBOX, fieldId: "00000000-0000-4000-8000-000000000000" },
      { slot: "gate_code", value: GATE, network: "Red" },
      { slot: "lockbox_code" },
    ]) {
      const refused = await code(propertyId, body);
      expect(refused.statusCode, JSON.stringify(body)).toBe(422);
      expect(refused.body).not.toContain(LOCKBOX);
    }
    const noPassword = await code(propertyId, { slot: "wifi_password", network: "Red" });
    expect(noPassword.statusCode).toBe(422);
    // A slot only ever holds a field of its own kind: the database refuses anything else.
    const door = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${propertyId}/guide/locked-fields`,
      { kind: "door_code", value: "D-5566" },
    );
    await expect(
      db.query(`UPDATE property SET lockbox_code_field_id = $2 WHERE id = $1`, [
        propertyId,
        (door.json() as { id: string }).id,
      ]),
    ).rejects.toThrow(/does not match/);
  });

  it("gives an agent, another workspace and a removed house the same 404, and asks for a recent sign-in", async () => {
    const propertyId = await newHouse("Casa Código Roles");
    const agent = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX }, team.agent);
    expect(agent.statusCode).toBe(404);
    expect(agent.body).not.toContain(LOCKBOX);
    const agentSaved = await saved(propertyId, "lockbox_code", team.agent);
    expect(agentSaved.statusCode).toBe(404);

    const other = await seedTeam(ctx, db, "housecode-other");
    const foreign = await wsApi(
      ctx,
      other.owner,
      "POST",
      other.workspaceId,
      `/properties/${propertyId}/house/code`,
      { slot: "lockbox_code", value: LOCKBOX },
    );
    expect(foreign.statusCode).toBe(404);

    await db.query(
      `UPDATE session_assurance SET strong_auth_at = now() - interval '1 hour' WHERE user_id = $1`,
      [team.admin.userId],
    );
    const stale = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX }, team.admin);
    expect(stale.statusCode).toBe(403);
    expect(stale.json()).toMatchObject({ code: "step_up_required" });
    await db.query(`UPDATE session_assurance SET strong_auth_at = now() WHERE user_id = $1`, [
      team.admin.userId,
    ]);

    // A recent sign-in without the second factor (the auditor's B3 condition 1).
    await db.query(`UPDATE session_assurance SET mfa_satisfied = false WHERE user_id = $1`, [
      team.admin.userId,
    ]);
    const noFactor = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX }, team.admin);
    expect(noFactor.statusCode).toBe(403);
    expect(noFactor.json()).toMatchObject({ code: "step_up_required" });
    expect(noFactor.body).not.toContain(LOCKBOX);
    const noFactorSaved = await saved(propertyId, "lockbox_code", team.admin);
    expect(noFactorSaved.statusCode).toBe(403);
    expect(await fieldsOf(propertyId)).toHaveLength(0);
    await db.query(`UPDATE session_assurance SET mfa_satisfied = true WHERE user_id = $1`, [
      team.admin.userId,
    ]);

    await db.query(
      `UPDATE property SET status = 'removed', removed_at = now(),
              purge_after = now() + interval '30 days' WHERE id = $1`,
      [propertyId],
    );
    const removed = await code(propertyId, { slot: "lockbox_code", value: LOCKBOX });
    expect(removed.statusCode).toBe(404);
    expect(await fieldsOf(propertyId)).toHaveLength(0);
  });
});

describe("«Usarlo en la llegada» (spec 044 FR-B07)", () => {
  it("offers and puts the one saved code of a kind in its empty slot", async () => {
    const propertyId = await newHouse("Casa Código Guardado");
    const create = (kind: string, value: string) =>
      wsApi(
        ctx,
        team.owner,
        "POST",
        team.workspaceId,
        `/properties/${propertyId}/guide/locked-fields`,
        {
          kind,
          value,
        },
      );
    const lockbox = (await create("lockbox_code", LOCKBOX)).json() as { id: string };
    await create("gate_code", GATE);
    await create("gate_code", "K2M5-5582");
    expect((await house(propertyId)).savedCodes).toEqual([
      { slot: "gate_code", count: 2 },
      { slot: "lockbox_code", count: 1 },
    ]);

    // Two gate codes: nothing to pick.
    expect((await saved(propertyId, "gate_code")).statusCode).toBe(409);
    const used = await saved(propertyId, "lockbox_code");
    expect(used.statusCode).toBe(200);
    expect(used.json()).toEqual({
      slot: "lockbox_code",
      accessMethod: "keybox",
      warnings: { noteHasCode: false },
    });
    const data = await house(propertyId);
    expect(data.codes.lockbox).toMatchObject({ fieldId: lockbox.id, set: true });
    expect(data.savedCodes).toEqual([{ slot: "gate_code", count: 2 }]);
    // A full slot is not changed this way.
    expect((await saved(propertyId, "lockbox_code")).statusCode).toBe(409);
  });
});

describe("a code with no house slot (spec 044 FR-B08)", () => {
  it("leaves a block naming the field in its section's draft, and guests reach it once published", async () => {
    const propertyId = await newHouse("Casa Código Puerta Borrador");
    const guide = async () =>
      (
        await wsApi(ctx, team.owner, "GET", team.workspaceId, `/properties/${propertyId}/guide`)
      ).json() as GuideView;
    const created = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${propertyId}/guide/locked-fields`,
      { kind: "door_code", label: "Código de la puerta", value: "D-7781", placeInDraft: true },
    );
    expect(created.statusCode, created.body).toBe(201);
    const field = created.json() as LockedFieldView;
    expect(field).toMatchObject({ sectionKind: "arrival", guestsSee: false });
    expect(created.body).not.toContain("D-7781");

    const before = await guide();
    const arrival = before.sections.find((section) => section.kind === "arrival")!;
    const block = arrival.items.find((item) => JSON.stringify(item).includes(field.id));
    expect(block).toBeDefined();
    expect(JSON.stringify(block)).toContain("Código de la puerta: ");
    expect(JSON.stringify(before)).not.toContain("D-7781");
    expect(before.lockedFields.find((each) => each.id === field.id)).toMatchObject({
      guestsSee: false,
      draftNames: true,
    });

    // Saved again from the interview: the same field changes, and the draft keeps one block.
    const ciphertext = async () =>
      (
        await db.query<{ id: string; value_ciphertext: Buffer }>(
          `SELECT id, value_ciphertext FROM restricted_value WHERE property_id = $1 AND kind = 'door_code'`,
          [propertyId],
        )
      ).rows;
    const [first] = await ciphertext();
    const again = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${propertyId}/guide/locked-fields`,
      { kind: "door_code", label: "Código de la puerta", value: "D-9902", placeInDraft: true },
    );
    expect(again.statusCode, again.body).toBe(201);
    expect((again.json() as LockedFieldView).id).toBe(field.id);
    expect(again.body).not.toContain("D-9902");
    const rows = await ciphertext();
    expect(rows.map((row) => row.id)).toEqual([field.id]);
    expect(rows[0]!.value_ciphertext.equals(first!.value_ciphertext)).toBe(false);
    const naming = (await guide()).sections
      .find((section) => section.kind === "arrival")!
      .items.filter((item) => JSON.stringify(item).includes(field.id));
    expect(naming).toHaveLength(1);

    await publish(ctx, team, propertyId);
    expect((await guide()).lockedFields.find((each) => each.id === field.id)).toMatchObject({
      guestsSee: true,
    });
  });

  it("says when a set field no block of the draft names, so the host knows what to do", async () => {
    const propertyId = await newHouse("Casa Código Sin Bloque");
    const created = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${propertyId}/guide/locked-fields`,
      { kind: "alarm_code", label: "Alarma", value: "A-5521" },
    );
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json()).toMatchObject({ guestsSee: false, draftNames: false });
  });
});

describe("the interview's one Wi-Fi question (spec 044 FR-B01)", () => {
  it("asks the network and the password together, then counts both covered", async () => {
    const propertyId = await newHouse("Casa Código Entrevista");
    await db.query(`UPDATE property SET wifi_network = 'CasaVerde-5G' WHERE id = $1`, [propertyId]);
    const started = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/properties/${propertyId}/guide/interview`,
      { sectionKind: "wifi" },
    );
    expect(started.statusCode).toBe(200);
    const view = started.json() as InterviewView;
    expect(view.question).toEqual({
      topicId: "wifi.password",
      sectionKind: "wifi",
      opensLockedField: "wifi_password",
      wifi: { network: "CasaVerde-5G", passwordSet: false },
    });
    await code(propertyId, { slot: "wifi_password", value: WIFI, network: "CasaVerde-5G" });
    const after = (
      await wsApi(
        ctx,
        team.owner,
        "GET",
        team.workspaceId,
        `/properties/${propertyId}/guide/interview/${view.sessionId}`,
      )
    ).json() as InterviewView;
    expect(after.question?.topicId).not.toMatch(/^wifi\.(network|password)$/);
    const everything = await everyRowAsText();
    expect(everything).not.toContain(WIFI);
  });
});
