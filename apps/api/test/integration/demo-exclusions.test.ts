import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  AdminCollections,
  AdminPayouts,
  AdminZone,
  BusinessDetail,
  BusinessList,
  SouvenirList,
} from "@guidesk/contracts";
import { costaRicaDate, previousMonthOf } from "@guidesk/domain";
import type { DbHandle } from "@guidesk/db";
import type { ObjectStoragePort } from "@guidesk/integrations";
import type { Vault } from "@guidesk/vault";
import { DB_HANDLE } from "../../src/database/database.module.js";
import { seedDemo, type DemoSeedResult } from "../../src/demo/seed.js";
import { VAULT } from "../../src/integrations/integrations.module.js";
import { JobQueueService } from "../../src/jobs/job-queue.service.js";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { createTestApp, GUIDE_URL } from "./test-app.js";

/**
 * Spec 031b US3 (T022, T023; FR-018, FR-019, FR-021, FR-022): the demo stays out of real
 * operations. «Pagos» and «Cobros» count real data only and list the demo with «Incluir demo»,
 * labelled; the payout export, its bank list and payout emails never see a demo earning, payout or
 * payout details, also after the demo workspace is purged; the business, souvenir and zone lists
 * label the demo network, and the business counts leave it out. Fictional data.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: Awaited<ReturnType<typeof staffAccount>>;
let owner = { email: "", workspaceId: "" };
let demo: DemoSeedResult;

/** The five months before this one, in Costa Rica: every demo statement is in one of them. */
const MONTHS = (() => {
  const months = [previousMonthOf(costaRicaDate(new Date()).slice(0, 7))];
  while (months.length < 5) months.push(previousMonthOf(months.at(-1)!));
  return months;
})();

const before: { payouts?: AdminPayouts; collections: Map<string, AdminCollections> } = {
  collections: new Map(),
};

async function get<T>(url: string): Promise<T> {
  const response = await adminCall(ctx, staff.cookie, "GET", url);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<T>();
}

/** The real tiles and the month's close day: what the demo must never change. */
const realPart = (body: AdminCollections) => ({ tiles: body.tiles, issuedOn: body.issuedOn });

/** Spec 035 FR-012: the tiles always add up the rows the page lists. */
const tileOf = <T>(rows: T[], amount: (row: T) => number) => ({
  amountCrc: rows.reduce((sum, row) => sum + amount(row), 0),
  count: rows.length,
});
const payoutTiles = (body: AdminPayouts) => ({
  ready: tileOf(
    body.hosts.filter((host) => host.status === "ready"),
    (host) => host.amountCrc,
  ),
  waiting: tileOf(
    body.hosts.filter((host) => host.waitingCrc !== 0),
    (host) => host.waitingCrc,
  ),
  rollsOver: tileOf(
    body.hosts.filter((host) => host.status === "rolls_over"),
    (host) => host.amountCrc,
  ),
});
const collectionTiles = (body: AdminCollections) => {
  const owed = body.statements.filter((row) => row.totalCrc > 0);
  return {
    commissions: tileOf(body.statements, (row) => row.commissionCrc),
    collected: tileOf(
      owed.filter((row) => row.status === "paid"),
      (row) => row.totalCrc,
    ),
    overdue: tileOf(
      owed.filter((row) => row.status === "overdue"),
      (row) => row.totalCrc,
    ),
  };
};

/** The bank export; 409 when no real host is ready, which leaves nothing to check in a list. */
async function exportBankList(): Promise<string | null> {
  const response = await adminCall(ctx, staff.cookie, "POST", "/payouts/export");
  if (response.statusCode === 409) return null;
  expect(response.statusCode, response.body).toBe(200);
  return response.body;
}

const demoInPendingBatches = async () =>
  (
    await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM payout p JOIN payout_batch b ON b.id = p.batch_id
        WHERE b.status = 'pending' AND (p.demo OR b.demo)`,
    )
  ).rows[0]!.n;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
  before.payouts = await get<AdminPayouts>("/payouts");
  for (const month of MONTHS) {
    before.collections.set(month, await get<AdminCollections>(`/collections?month=${month}`));
  }
  const created = await newOwner(ctx, "demo-fuera");
  owner = { email: created.email, workspaceId: "" };
  demo = await seedDemo(
    {
      db: ctx.app.get<DbHandle>(DB_HANDLE).db,
      vault: ctx.app.get<Vault>(VAULT),
      storage: ctx.app.get<ObjectStoragePort>(OBJECT_STORAGE),
      jobs: ctx.app.get(JobQueueService),
    },
    { email: created.email, guideUrl: GUIDE_URL, staffUserId: staff.userId },
  );
  owner.workspaceId = demo.workspaceId;
}, 120_000);

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("«Pagos» without the demo (FR-018, FR-019, FR-021)", () => {
  it("counts real hosts only, and with «Incluir demo» lists and counts the demo host too", async () => {
    const body = await get<AdminPayouts>("/payouts");
    expect(body.tiles).toEqual(before.payouts!.tiles);
    expect(body.hosts.every((host) => !host.demo)).toBe(true);
    expect(body.batches.every((batch) => !batch.demo)).toBe(true);

    const withDemo = await get<AdminPayouts>("/payouts?includeDemo=true");
    expect(withDemo.tiles).toEqual(payoutTiles(withDemo));
    expect(body.tiles).toEqual(payoutTiles(body));
    const host = withDemo.hosts.find((line) => line.workspaceId === demo.workspaceId);
    expect(host).toMatchObject({ demo: true, name: "Demo · Guidesk" });
    const batch = withDemo.batches.find((line) =>
      line.payouts.some((payout) => payout.workspaceId === demo.workspaceId),
    );
    expect(batch).toMatchObject({ status: "closed", demo: true });
    expect(batch!.payouts).toMatchObject([{ workspaceId: demo.workspaceId, status: "paid" }]);
    expect((await adminCall(ctx, staff.cookie, "GET", "/payouts?includeDemo=yes")).statusCode).toBe(
      422,
    );
  });

  it("never freezes, lists or emails a demo payout", async () => {
    const sentBefore = ctx.email.sent.length;
    const csv = await exportBankList();
    if (csv !== null) {
      expect(csv).not.toContain("Anfitrión Demo");
      expect(csv).not.toContain("88880000");
    }
    expect(await demoInPendingBatches()).toBe(0);
    // A demo host is never asked for its details either: it is not in the plan.
    const asked = await adminCall(ctx, staff.cookie, "POST", "/payouts/request-details", {
      workspaceId: demo.workspaceId,
    });
    expect(asked.statusCode).toBe(409);
    expect(ctx.email.sent.slice(sentBefore).filter((m) => m.to === owner.email)).toEqual([]);
  });
});

describe("«Cobros» without the demo (FR-021)", () => {
  it("keeps every month's real tiles, and with «Incluir demo» lists and counts demo statements", async () => {
    let listed = 0;
    for (const month of MONTHS) {
      const body = await get<AdminCollections>(`/collections?month=${month}`);
      expect(realPart(body)).toEqual(realPart(before.collections.get(month)!));
      expect(body.statements.every((row) => !row.demo)).toBe(true);
      const withDemo = await get<AdminCollections>(`/collections?month=${month}&includeDemo=true`);
      expect(withDemo.tiles).toEqual(collectionTiles(withDemo));
      expect(body.tiles).toEqual(collectionTiles(body));
      const demoRows = withDemo.statements.filter((row) => row.demo);
      for (const row of demoRows) expect(row.invoiceReference).toMatch(/^DEMO-\d{6}-\d{6}$/);
      listed += demoRows.length;
      const exported = await adminCall(
        ctx,
        staff.cookie,
        "GET",
        `/collections/export?month=${month}&includeDemo=true`,
      );
      expect(exported.statusCode, exported.body).toBe(200);
      expect(exported.body).not.toContain("DEMO-");
    }
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM business_statement WHERE demo AND month = ANY($1)`,
      [MONTHS],
    );
    expect(listed).toBe(rows[0]!.n);
    expect(listed).toBeGreaterThan(0);
  });
});

describe("the demo network in the admin lists (FR-022)", () => {
  it("leaves demo businesses out of the list and counts, and labels them with «Incluir demo»", async () => {
    const body = await get<BusinessList>("/businesses");
    const { rows } = await db.query<{ status: string; n: number }>(
      `SELECT status, count(*)::int AS n FROM business WHERE NOT demo GROUP BY status`,
    );
    const counts = { all: 0, active: 0, warned: 0, out: 0 };
    for (const row of rows) {
      counts[row.status as "active" | "warned" | "out"] = row.n;
      counts.all += row.n;
    }
    expect(body.counts).toEqual(counts);
    // Spec 035 FR-012: without the box the list is real businesses only, like its counts.
    expect(body.items.every((item) => !item.demo)).toBe(true);
    const withDemo = await get<BusinessList>("/businesses?includeDemo=true");
    expect(withDemo.counts.all).toBe(withDemo.items.length);
    // Other files' demo businesses may share this database; the network's six are among them.
    const demoItems = withDemo.items.filter((item) => item.demo);
    expect(demoItems.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        "Artesanía El Guayabo",
        "Bosque Nuboso Tours",
        "Café y Cacao La Loma",
        "Marisquería Brisa",
        "Soda La Ceiba",
        "Volcán y Río Aventura",
      ]),
    );
    const { rows: demoRows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM business WHERE demo`,
    );
    expect(demoItems).toHaveLength(demoRows[0]!.n);
    const detail = await get<BusinessDetail>(`/businesses/${demoItems[0]!.id}`);
    expect(detail.demo).toBe(true);
  });

  it("lists the demo shops' souvenirs only with «Incluir demo», labelled, and the demo zone", async () => {
    // Spec 035 FR-012: unticked, the catalog shows real shops only.
    const real = await get<SouvenirList>("/souvenirs");
    expect(real.items.some((item) => item.shop.demo)).toBe(false);
    const souvenirs = await get<SouvenirList>("/souvenirs?includeDemo=true");
    const demoShops = souvenirs.items.filter((item) => item.shop.demo);
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM souvenir s JOIN business b ON b.id = s.shop_id WHERE b.demo`,
    );
    expect(demoShops.length).toBe(rows[0]!.n);
    expect(demoShops.length).toBeGreaterThanOrEqual(6);
    const zones = await get<AdminZone[]>("/zones");
    const { rows: demoZones } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM zone WHERE demo`,
    );
    expect(zones.filter((zone) => zone.demo)).toHaveLength(demoZones[0]!.n);
    expect(zones.find((zone) => zone.slug === "demo")?.demo).toBe(true);
  });
});

describe("after the demo workspace is purged (US3 acceptance 7)", () => {
  it("keeps its earnings and payout out of «Pagos» and the export", async () => {
    await db.query(
      `UPDATE workspace SET status = 'pending_deletion', purge_after = now() - interval '1 minute'
        WHERE id = $1`,
      [demo.workspaceId],
    );
    await db.query(`SELECT * FROM purge_due_workspaces()`);
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM host_earning WHERE demo AND workspace_id IS NULL`,
    );
    expect(rows[0]!.n).toBeGreaterThan(0);

    const body = await get<AdminPayouts>("/payouts");
    expect(body.tiles).toEqual(before.payouts!.tiles);
    expect(body.batches.every((batch) => !batch.demo)).toBe(true);
    const csv = await exportBankList();
    if (csv !== null) expect(csv).not.toContain("Anfitrión Demo");
    expect(await demoInPendingBatches()).toBe(0);
  });
});
