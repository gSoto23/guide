import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { HostEarnings, PayoutDetailsRecord } from "@guidesk/contracts";
import { staffAccount } from "./admin-helpers.js";
import { insertBusiness } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api, newOwner } from "./invitation-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 031 US4 (T029; FR-025 to FR-030, AC-SEC-001, AC-SEC-003, AC-SEC-006): owners and admins
 * save how Guidesk pays them after a recent sign-in check; the database holds the vault envelope and
 * the masked hint only; no answer, security event or email carries the number, the holder's name or
 * ID; each change is logged and emailed to the owners. Made-up numbers only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;

const IBAN = "CR05015202001026284066";
const SINPE = {
  method: "sinpe_movil",
  number: "8888-5634",
  holderName: "Ana Prueba Mora",
  holderId: "1-0234-0567",
};
const SECRETS = ["88885634", "8888-5634", "Ana Prueba Mora", "102340567", "1-0234-0567", IBAN];

const path = "/payout-details";

function carriesSecret(text: string): boolean {
  return SECRETS.some((secret) => text.includes(secret));
}

async function stored(workspaceId: string) {
  const { rows } = await db.query<{
    method: string;
    hint: string;
    details_ciphertext: Buffer;
    data_key_id: string;
  }>(
    `SELECT method, hint, details_ciphertext, data_key_id FROM payout_details WHERE workspace_id = $1`,
    [workspaceId],
  );
  return rows[0];
}

async function events(workspaceId: string) {
  const { rows } = await db.query<{ metadata: Record<string, unknown>; actor_user_id: string }>(
    `SELECT metadata, actor_user_id FROM security_event
     WHERE workspace_id = $1 AND type = 'payout_details.changed' ORDER BY occurred_at`,
    [workspaceId],
  );
  return rows;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "datos-pago");
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("PUT /v1/workspaces/:id/payout-details (FR-025 to FR-029)", () => {
  it("saves a SINPE Móvil number encrypted, answers the hint only, logs it and emails the owner", async () => {
    const response = await wsApi(ctx, team.admin, "PUT", team.workspaceId, path, SINPE);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toMatchObject({ method: "sinpe_movil", hint: "SINPE Móvil ···· 5634" });
    expect(carriesSecret(response.body)).toBe(false);

    const row = await stored(team.workspaceId);
    expect(row).toMatchObject({ method: "sinpe_movil", hint: "SINPE Móvil ···· 5634" });
    expect(row!.data_key_id).toMatch(/^[0-9a-f-]{36}$/);
    const envelope = row!.details_ciphertext;
    expect(envelope.length).toBeGreaterThan(40);
    expect(carriesSecret(envelope.toString("latin1"))).toBe(false);
    expect(carriesSecret(envelope.toString("utf8"))).toBe(false);

    expect(await events(team.workspaceId)).toEqual([
      { metadata: { method: "sinpe_movil", created: true }, actor_user_id: team.admin.userId },
    ]);
    // Emails go through the outbox queue (research D11).
    const { rows: mail } = await db.query<{ data: { to: string; text: string; html: string } }>(
      `SELECT data FROM pgboss.job
       WHERE name = 'email.send' AND data->>'template' = 'payout_details.changed'
         AND data->>'to' IN ($1, $2, $3)`,
      [team.owner.email, team.admin.email, team.agent.email],
    );
    expect(mail.map((job) => job.data.to)).toEqual([team.owner.email]);
    expect(mail[0]!.data.text).toContain("SINPE Móvil ···· 5634");
    expect(carriesSecret(`${mail[0]!.data.text}${mail[0]!.data.html}`)).toBe(false);

    const read = await wsApi(ctx, team.owner, "GET", team.workspaceId, path);
    expect(read.statusCode).toBe(200);
    const record = read.json<PayoutDetailsRecord>();
    expect(record).toMatchObject({ method: "sinpe_movil", hint: "SINPE Móvil ···· 5634" });
    expect(record.changedBy).toBeTruthy();
    expect(carriesSecret(read.body)).toBe(false);
    const earnings = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/earnings");
    expect(earnings.json<HostEarnings>().details).toMatchObject({
      method: "sinpe_movil",
      hint: "SINPE Móvil ···· 5634",
    });
  });

  it("replaces them with an IBAN typed with spaces", async () => {
    const response = await wsApi(ctx, team.owner, "PUT", team.workspaceId, path, {
      method: "iban",
      number: "cr05 0152 0200 1026 2840 66",
      holderName: "Ana Prueba Mora",
      holderId: "102340567",
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toMatchObject({ method: "iban", hint: "IBAN ···· 4066" });
    expect((await stored(team.workspaceId))?.hint).toBe("IBAN ···· 4066");
    expect((await events(team.workspaceId)).at(-1)?.metadata).toEqual({
      method: "iban",
      created: false,
    });
  });

  it("explains a wrong IBAN, SINPE Móvil number or holder, and saves nothing", async () => {
    const before = await stored(team.workspaceId);
    const cases: [object, string][] = [
      [{ ...SINPE, method: "iban", number: "CR06015202001026284066" }, "invalid_iban"],
      [{ ...SINPE, method: "iban", number: "ES05015202001026284066" }, "invalid_iban"],
      [{ ...SINPE, number: "2222-3333" }, "invalid_sinpe"],
      [{ ...SINPE, number: "8888563" }, "invalid_sinpe"],
      [{ ...SINPE, holderName: "A" }, "invalid_holder"],
      [{ ...SINPE, holderId: "12" }, "invalid_holder"],
    ];
    for (const [body, code] of cases) {
      const response = await wsApi(ctx, team.owner, "PUT", team.workspaceId, path, body);
      expect(response.statusCode, code).toBe(422);
      expect(response.json()).toMatchObject({ code });
      expect(carriesSecret(response.body)).toBe(false);
    }
    const extra = await wsApi(ctx, team.owner, "PUT", team.workspaceId, path, {
      ...SINPE,
      note: "x",
    });
    expect(extra.statusCode).toBe(422);
    expect(await stored(team.workspaceId)).toEqual(before);
  });

  it("asks for a recent sign-in check first, and saves nothing until then (FR-028)", async () => {
    const before = await stored(team.workspaceId);
    await db.query(
      `UPDATE session_assurance SET strong_auth_at = now() - interval '1 hour' WHERE user_id = $1`,
      [team.owner.userId],
    );
    const response = await wsApi(ctx, team.owner, "PUT", team.workspaceId, path, SINPE);
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "step_up_required" });
    expect(await stored(team.workspaceId)).toEqual(before);
    await db.query(`UPDATE session_assurance SET strong_auth_at = now() WHERE user_id = $1`, [
      team.owner.userId,
    ]);
  });
});

describe("who may read or change payout details (US4 acceptance 5, role matrix)", () => {
  it("refuses invitados (403), other workspaces, businesses and staff (404), and the signed out (401)", async () => {
    for (const method of ["GET", "PUT"] as const) {
      const response = await wsApi(ctx, team.agent, method, team.workspaceId, path, SINPE);
      expect(response.statusCode, method).toBe(403);
    }
    const url = `/api/v1/workspaces/${team.workspaceId}${path}`;
    const other = await newOwner(ctx, "datos-pago-otra");
    const shop = await insertBusiness(db, {
      name: "Soda Datos De Pago",
      country: "BZ",
      latitude: 17.25,
      longitude: -88.76,
    });
    const businessOwner = uniqueEmail("dueno-datos-pago");
    const cashier = uniqueEmail("caja-datos-pago");
    await db.query(
      `INSERT INTO business_access (business_id, email, role)
       VALUES ($1, $2, 'owner'), ($1, $3, 'cashier')`,
      [shop, businessOwner, cashier],
    );
    const staff = await staffAccount(ctx, db, { passkey: true });
    const outsiders = [
      other.cookie,
      await signIn(ctx, businessOwner),
      await signIn(ctx, cashier),
      staff.cookie,
    ];
    for (const cookie of outsiders) {
      expect((await api(ctx, "GET", url, cookie)).statusCode).toBe(404);
      expect((await api(ctx, "PUT", url, cookie, SINPE)).statusCode).toBe(404);
    }
    expect((await api(ctx, "GET", url)).statusCode).toBe(401);
    expect((await api(ctx, "PUT", url, undefined, SINPE)).statusCode).toBe(401);
  });
});
