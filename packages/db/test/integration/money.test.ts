import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  businessStatement,
  businessStatementLine,
  createDb,
  hostEarning,
  membership,
  payoutDetails,
  auditWarning,
  purchase,
  user,
  withRlsContext,
  workspace,
  workspaceDataKey,
  type DbHandle,
} from "../../src/index.js";
import {
  aCode,
  aPhoto,
  aPurchase,
  aValidation,
  asAccess,
  expectDbError,
  providerWorld,
  purchaseValues,
  type ProviderWorld,
} from "./provider-fixtures.js";

/**
 * Spec 031 (T008, data-model.md): the earnings trigger, the append-only ledgers, and who reads
 * statements, earnings and payout details. Fictional data.
 */
let handle: DbHandle;
let world: ProviderWorld;
let agent: string;
let otherHost: string;
let otherWs: string;

async function earnings(purchaseId: string) {
  return handle.db
    .select({ amountCrc: hostEarning.amountCrc, source: hostEarning.source })
    .from(hostEarning)
    .where(eq(hostEarning.purchaseId, purchaseId))
    .orderBy(asc(hostEarning.createdAt));
}

async function aStatement(businessId: string, month: string) {
  const [statement] = await handle.db
    .insert(businessStatement)
    .values({
      businessId,
      month,
      purchasesCount: 1,
      salesCrc: 30_000,
      commissionCrc: 1_500,
      creditsCrc: 0,
      totalCrc: 1_500,
      invoiceReference: `SIM-${month.replace("-", "")}-000001`,
      status: "sent",
      dueOn: "2026-12-10",
    })
    .returning({ id: businessStatement.id });
  return statement!.id;
}

function asHost<T>(
  userId: string,
  workspaceId: string,
  fn: Parameters<typeof withRlsContext<T>>[2],
) {
  return withRlsContext(handle.db, { userId, workspaceId }, fn);
}

/** A pending batch with one payout holding the share of a new purchase. */
async function aFrozenPayout(): Promise<{ batch: string; payout: string }> {
  const code = await aCode(world);
  const bought = await aPurchase(world, code, 30_000);
  const { rows } = await handle.db.execute<{ batch: string; payout: string }>(sql`
    WITH b AS (
      INSERT INTO payout_batch (payout_on, created_by) VALUES ('2099-12-31', ${world.staff})
      RETURNING id),
    p AS (
      INSERT INTO payout (batch_id, workspace_id, amount_crc, details_hint)
      SELECT b.id, ${world.ws}, 600, 'IBAN ···· 4066' FROM b RETURNING id, batch_id),
    l AS (
      INSERT INTO payout_line (payout_id, host_earning_id, amount_crc)
      SELECT p.id, e.id, e.amount_crc FROM p, host_earning e WHERE e.purchase_id = ${bought.id})
    SELECT p.batch_id AS batch, p.id AS payout FROM p`);
  return rows[0]!;
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  world = await providerWorld(handle);
  agent = `agent-${randomUUID()}`;
  otherHost = `other-host-${randomUUID()}`;
  otherWs = randomUUID();
  await handle.db.insert(user).values(
    [agent, otherHost].map((id) => ({
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
    })),
  );
  await handle.db.insert(workspace).values({ id: otherWs, name: "Otras", createdBy: otherHost });
  await handle.db.insert(membership).values([
    { workspaceId: world.ws, userId: agent, role: "agent" },
    { workspaceId: otherWs, userId: otherHost, role: "owner" },
  ]);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("host earnings trigger (research D7)", () => {
  it("credits the host's share, then appends corrections up to a cancellation", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 30_000);
    expect(await earnings(bought.id)).toEqual([{ amountCrc: 600, source: "purchase" }]);
    const [entry] = await handle.db
      .select({
        ws: hostEarning.workspaceId,
        business: hostEarning.businessId,
        house: hostEarning.propertyId,
      })
      .from(hostEarning)
      .where(eq(hostEarning.purchaseId, bought.id));
    expect(entry).toMatchObject({ ws: world.ws, business: world.bizA });
    expect(entry!.house).not.toBeNull();

    await handle.db
      .update(purchase)
      .set({ totalCrc: 20_000, correctedAt: new Date() })
      .where(eq(purchase.id, bought.id));
    await handle.db
      .update(purchase)
      .set({ cancelledAt: new Date() })
      .where(eq(purchase.id, bought.id));
    expect(await earnings(bought.id)).toEqual([
      { amountCrc: 600, source: "purchase" },
      { amountCrc: -200, source: "correction" },
      { amountCrc: -400, source: "correction" },
    ]);
  });

  it("dates a purchase whose phone clock is before the validation at the validation (SEC-P3-01)", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const photoId = await aPhoto(world, validationId);
    const [bought] = await handle.db
      .insert(purchase)
      .values(
        purchaseValues(world, validationId, photoId, 30_000, {
          deviceTime: new Date("2026-01-15T12:00:00Z"),
        }),
      )
      .returning({ id: purchase.id, deviceTime: purchase.deviceTime });
    const [validated] = await handle.db
      .execute<{ at: Date }>(
        sql`SELECT created_at AS at FROM code_validation WHERE id = ${validationId}`,
      )
      .then((result) => result.rows);
    expect(bought!.deviceTime.getTime()).toBe(new Date(validated!.at).getTime());
    const [earned] = await handle.db
      .select({ at: hostEarning.earnedAt })
      .from(hostEarning)
      .where(eq(hostEarning.purchaseId, bought!.id));
    expect(earned!.at.getTime()).toBe(bought!.deviceTime.getTime());
    const warnings = await handle.db
      .select({ rule: auditWarning.rule })
      .from(auditWarning)
      .where(eq(auditWarning.purchaseId, bought!.id));
    expect(warnings).toEqual([{ rule: "device_time_odd" }]);
  });

  it("credits nothing when the share rounds to zero", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 1);
    expect(await earnings(bought.id)).toEqual([]);
  });

  it("files a share a correction raises from zero as the purchase's entry (audit S1)", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 1);
    await handle.db
      .update(purchase)
      .set({ totalCrc: 30_000, correctedAt: new Date() })
      .where(eq(purchase.id, bought.id));
    await handle.db
      .update(purchase)
      .set({ totalCrc: 20_000, correctedAt: new Date() })
      .where(eq(purchase.id, bought.id));
    expect(await earnings(bought.id)).toEqual([
      { amountCrc: 600, source: "purchase" },
      { amountCrc: -200, source: "correction" },
    ]);
  });
});

describe("host earnings trigger through the business's own changes (review S7)", () => {
  it("appends the correction and the cancellation the owner makes within 30 minutes", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 30_000);
    await asAccess(world, world.owner, world.bizA, (tx) =>
      tx.update(purchase).set({ totalCrc: 20_000 }).where(eq(purchase.id, bought.id)),
    );
    await asAccess(world, world.owner, world.bizA, (tx) =>
      tx.update(purchase).set({ cancelledAt: new Date() }).where(eq(purchase.id, bought.id)),
    );
    expect(await earnings(bought.id)).toEqual([
      { amountCrc: 600, source: "purchase" },
      { amountCrc: -200, source: "correction" },
      { amountCrc: -400, source: "correction" },
    ]);
  });
});

describe("append-only ledgers", () => {
  it("refuses updates and deletes of earnings and statement lines to the app role", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 10_000);
    const statementId = await aStatement(world.bizA, "2026-01");
    await handle.db
      .insert(businessStatementLine)
      .values({ statementId, kind: "purchase", purchaseId: bought.id, amountCrc: 500 });
    await expectDbError(
      asHost(world.staff, world.ws, (tx) => tx.update(hostEarning).set({ amountCrc: 1 })),
      /permission denied/,
    );
    await expectDbError(
      asHost(world.staff, world.ws, (tx) => tx.delete(hostEarning)),
      /permission denied/,
    );
    await expectDbError(
      asHost(world.staff, world.ws, (tx) =>
        tx
          .update(businessStatementLine)
          .set({ amountCrc: 1 })
          .where(eq(businessStatementLine.statementId, statementId)),
      ),
      /permission denied/,
    );
    await expectDbError(
      asHost(world.staff, world.ws, (tx) =>
        tx.delete(businessStatementLine).where(eq(businessStatementLine.statementId, statementId)),
      ),
      /permission denied/,
    );
    await expectDbError(
      asHost(world.staff, world.ws, (tx) => tx.update(businessStatement).set({ totalCrc: 1 })),
      /permission denied/,
    );
  });
});

describe("paid payouts never change (audit B3)", () => {
  const closeBatch = (batch: string) =>
    handle.db.execute(
      sql`UPDATE payout_batch SET status = 'closed', closed_at = now() WHERE id = ${batch}`,
    );

  it("refuses to reopen, edit or empty a paid payout and its closed batch", async () => {
    const { batch, payout } = await aFrozenPayout();
    await handle.db.execute(sql`
      UPDATE payout SET status = 'paid', paid_on = '2099-12-31', paid_by = ${world.staff}
      WHERE id = ${payout}`);
    await closeBatch(batch);
    const refused = /only pending to paid or released/;
    await expectDbError(
      handle.db.execute(
        sql`UPDATE payout SET status = 'pending', paid_on = NULL WHERE id = ${payout}`,
      ),
      refused,
    );
    await expectDbError(
      handle.db.execute(sql`UPDATE payout SET amount_crc = 1 WHERE id = ${payout}`),
      refused,
    );
    await expectDbError(
      handle.db.execute(sql`UPDATE payout SET details_changed_at = now() WHERE id = ${payout}`),
      refused,
    );
    const lines = /payout lines change only by releasing their payout/;
    await expectDbError(
      handle.db.execute(sql`DELETE FROM payout_line WHERE payout_id = ${payout}`),
      lines,
    );
    await expectDbError(
      handle.db.execute(sql`UPDATE payout_line SET amount_crc = 1 WHERE payout_id = ${payout}`),
      lines,
    );
    // Deleting the payout cascades to its lines, and is refused with them.
    await expectDbError(handle.db.execute(sql`DELETE FROM payout WHERE id = ${payout}`), lines);
    // Staff in the app are refused the same way.
    await expectDbError(
      asHost(world.staff, world.ws, (tx) =>
        tx.execute(sql`DELETE FROM payout_line WHERE payout_id = ${payout}`),
      ),
      lines,
    );
    await expectDbError(
      handle.db.execute(
        sql`UPDATE payout_batch SET status = 'pending', closed_at = NULL WHERE id = ${batch}`,
      ),
      /only pending to closed/,
    );
    // A purge may still clear the workspace (ON DELETE SET NULL).
    await handle.db.execute(sql`UPDATE payout SET workspace_id = NULL WHERE id = ${payout}`);
    const { rows } = await handle.db.execute<{ lines: number }>(
      sql`SELECT count(*)::int AS lines FROM payout_line WHERE payout_id = ${payout}`,
    );
    expect(rows[0]!.lines).toBe(1);
  });

  it("frees a released payout's lines, as «Marcar como pagados» does", async () => {
    const { batch, payout } = await aFrozenPayout();
    await expectDbError(
      handle.db.execute(sql`DELETE FROM payout_line WHERE payout_id = ${payout}`),
      /payout lines change only by releasing their payout/,
    );
    await handle.db.execute(sql`UPDATE payout SET status = 'released' WHERE id = ${payout}`);
    await handle.db.execute(sql`DELETE FROM payout_line WHERE payout_id = ${payout}`);
    await closeBatch(batch);
    await expectDbError(
      handle.db.execute(
        sql`UPDATE payout SET status = 'paid', paid_on = now() WHERE id = ${payout}`,
      ),
      /only pending to paid or released/,
    );
  });
});

describe("who reads statements (owner only, never the cashier)", () => {
  it("shows a statement to its business's owner and staff, nobody else", async () => {
    const statementId = await aStatement(world.bizA, "2026-02");
    const read = (tx: Parameters<Parameters<typeof asAccess>[3]>[0]) =>
      tx
        .select({ id: businessStatement.id })
        .from(businessStatement)
        .where(eq(businessStatement.id, statementId));
    expect(await asAccess(world, world.owner, world.bizA, read)).toHaveLength(1);
    expect(await asAccess(world, world.cashier, world.bizA, read)).toHaveLength(0);
    expect(await asAccess(world, world.otherCashier, world.bizB, read)).toHaveLength(0);
    expect(await asHost(world.host, world.ws, read)).toHaveLength(0);
    expect(await asHost(world.staff, world.ws, read)).toHaveLength(1);
  });

  it("lets staff change only the payment and call columns", async () => {
    const statementId = await aStatement(world.bizA, "2026-03");
    await asHost(world.staff, world.ws, (tx) =>
      tx
        .update(businessStatement)
        .set({
          status: "paid",
          paidOn: "2026-12-04",
          paidMethod: "sinpe_movil",
          paidBy: world.staff,
        })
        .where(eq(businessStatement.id, statementId)),
    );
    const [row] = await handle.db
      .select({ status: businessStatement.status })
      .from(businessStatement)
      .where(eq(businessStatement.id, statementId));
    expect(row!.status).toBe("paid");
    // The owner has no update policy: its update matches no row, and nothing changes.
    await asAccess(world, world.owner, world.bizA, (tx) =>
      tx
        .update(businessStatement)
        .set({ calledAt: new Date(), callNote: "x" })
        .where(eq(businessStatement.id, statementId)),
    );
    const [after] = await handle.db
      .select({ note: businessStatement.callNote })
      .from(businessStatement)
      .where(eq(businessStatement.id, statementId));
    expect(after!.note).toBeNull();
  });
});

describe("who reads payouts (staff; a payout and its lines also to its workspace's owners)", () => {
  it("hides batches from hosts, and payouts and lines from the invitado, another workspace and businesses", async () => {
    const { batch, payout } = await aFrozenPayout();
    const payouts = (tx: Parameters<Parameters<typeof asAccess>[3]>[0]) =>
      tx.execute(sql`SELECT id FROM payout WHERE id = ${payout}`).then((r) => r.rows);
    const batches = (tx: Parameters<Parameters<typeof asAccess>[3]>[0]) =>
      tx.execute(sql`SELECT id FROM payout_batch WHERE id = ${batch}`).then((r) => r.rows);
    const lines = (tx: Parameters<Parameters<typeof asAccess>[3]>[0]) =>
      tx
        .execute(sql`SELECT payout_id FROM payout_line WHERE payout_id = ${payout}`)
        .then((r) => r.rows);
    expect(await asHost(world.staff, world.ws, payouts)).toHaveLength(1);
    expect(await asHost(world.staff, world.ws, batches)).toHaveLength(1);
    expect(await asHost(world.staff, world.ws, lines)).toHaveLength(1);
    expect(await asHost(world.host, world.ws, payouts)).toHaveLength(1);
    expect(await asHost(world.host, world.ws, batches)).toHaveLength(0);
    expect(await asHost(world.host, world.ws, lines)).toHaveLength(1);
    for (const read of [payouts, batches, lines]) {
      expect(await asHost(agent, world.ws, read)).toHaveLength(0);
      expect(await asHost(otherHost, otherWs, read)).toHaveLength(0);
      expect(await asAccess(world, world.cashier, world.bizA, read)).toHaveLength(0);
      expect(await asAccess(world, world.owner, world.bizA, read)).toHaveLength(0);
    }
    // Nobody but staff writes them.
    await expectDbError(
      asHost(world.host, world.ws, (tx) =>
        tx.execute(
          sql`INSERT INTO payout_batch (payout_on, created_by) VALUES ('2099-12-30', ${world.host})`,
        ),
      ),
      /row-level security/,
    );
  });
});

describe("who reads earnings and payout details (owners and admins)", () => {
  it("shows earnings to the workspace's owner, not to its invitado or another workspace", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 30_000);
    const read = (tx: Parameters<Parameters<typeof asAccess>[3]>[0]) =>
      tx
        .select({ id: hostEarning.id })
        .from(hostEarning)
        .where(eq(hostEarning.purchaseId, bought.id));
    expect(await asHost(world.host, world.ws, read)).toHaveLength(1);
    expect(await asHost(agent, world.ws, read)).toHaveLength(0);
    expect(await asHost(otherHost, otherWs, read)).toHaveLength(0);
    expect(await asAccess(world, world.owner, world.bizA, read)).toHaveLength(0);
  });

  it("never lets the app role read the ciphertext, only the hint", async () => {
    const [key] = await handle.db
      .insert(workspaceDataKey)
      .values({ workspaceId: world.ws, wrappedKey: Buffer.from("wrapped"), kmsKeyId: "local" })
      .returning({ id: workspaceDataKey.id });
    await asHost(world.host, world.ws, (tx) =>
      tx.insert(payoutDetails).values({
        workspaceId: world.ws,
        method: "sinpe_movil",
        detailsCiphertext: Buffer.from("ciphertext"),
        dataKeyId: key!.id,
        hint: "SINPE Móvil ···· 5634",
        changedBy: world.host,
      }),
    );
    expect(
      await asHost(world.host, world.ws, (tx) =>
        tx
          .select({ hint: payoutDetails.hint })
          .from(payoutDetails)
          .where(eq(payoutDetails.workspaceId, world.ws)),
      ),
    ).toEqual([{ hint: "SINPE Móvil ···· 5634" }]);
    expect(
      await asHost(world.staff, world.ws, (tx) =>
        tx
          .select({ hint: payoutDetails.hint })
          .from(payoutDetails)
          .where(eq(payoutDetails.workspaceId, world.ws)),
      ),
    ).toHaveLength(1);
    await expectDbError(
      asHost(world.host, world.ws, (tx) =>
        tx.select({ c: payoutDetails.detailsCiphertext }).from(payoutDetails),
      ),
      /permission denied/,
    );
    expect(
      await asHost(agent, world.ws, (tx) =>
        tx.select({ hint: payoutDetails.hint }).from(payoutDetails),
      ),
    ).toEqual([]);
    const counted = await handle.db.execute<{ n: string }>(
      sql`SELECT count(*) AS n FROM payout_details`,
    );
    expect(Number(counted.rows[0]!.n)).toBeGreaterThan(0);
  });
});
