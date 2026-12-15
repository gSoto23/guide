import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { PAID_PLANS, PLANS } from "@guidesk/domain";
import {
  createDb,
  membership,
  PAID_PLAN_VALUES,
  PLAN_VALUES,
  property,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * Plans per house in the database (spec 034a research R3, R4; AC-SEC-001, AC-SEC-002). A host
 * request (guidesk_app through withRlsContext) never changes a house's plan, creates a house only
 * on Free or on the account's plan for extra houses, and never leaves more than 2 active Free
 * houses, also when two run at once. Setup runs as the owner, like staff saves and jobs.
 */
let handle: DbHandle;
const ana = `ana-${randomUUID()}`;

async function account(extra: "pro" | "business" | null = null): Promise<string> {
  const id = randomUUID();
  await handle.db
    .insert(workspace)
    .values({ id, name: "Hospedajes Ensayo", createdBy: ana, extraPropertyPlan: extra });
  await handle.db.insert(membership).values({ workspaceId: id, userId: ana, role: "owner" });
  return id;
}

const house = (workspaceId: string, plan: "free" | "pro" | "business" = "free") => ({
  workspaceId,
  name: "Casa Ensayo",
  guideLanguages: ["es" as const],
  setupStatus: "needs_details" as const,
  source: "manual" as const,
  plan,
  createdBy: ana,
});

/** Inserts a house as the owner (system code), active or removed. */
async function seedHouse(
  workspaceId: string,
  plan: "free" | "pro" | "business" = "free",
  removed = false,
): Promise<string> {
  const [row] = await handle.db
    .insert(property)
    .values({
      ...house(workspaceId, plan),
      ...(removed
        ? {
            status: "removed" as const,
            removedAt: new Date(),
            purgeAfter: new Date(Date.now() + 30 * 86_400_000),
          }
        : {}),
    })
    .returning({ id: property.id });
  return row!.id;
}

/** Inserts a house as the account's owner, through a host request. */
function hostInsert(workspaceId: string, plan: "free" | "pro" | "business" = "free") {
  return withRlsContext(handle.db, { userId: ana, workspaceId }, (tx) =>
    tx.insert(property).values(house(workspaceId, plan)).returning({ id: property.id }),
  );
}

function hostUpdate(
  workspaceId: string,
  propertyId: string,
  values: Partial<typeof property.$inferInsert>,
) {
  return withRlsContext(handle.db, { userId: ana, workspaceId }, (tx) =>
    tx.update(property).set(values).where(eq(property.id, propertyId)),
  );
}

async function failure(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the write to fail").toBeDefined();
  return `${error?.message ?? ""} ${error?.cause?.message ?? ""}`;
}

async function plans(workspaceId: string): Promise<string[]> {
  const rows = await handle.db
    .select({ plan: property.plan })
    .from(property)
    .where(eq(property.workspaceId, workspaceId));
  return rows.map((row) => row.plan).sort();
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  await handle.db.insert(user).values({ id: ana, name: ana, email: `${ana}@example.com` });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("plans per house in the database (spec 034a)", () => {
  it("keeps the plan lists in step with the domain", () => {
    expect([...PLAN_VALUES]).toEqual([...PLANS]);
    expect([...PAID_PLAN_VALUES]).toEqual([...PAID_PLANS]);
  });

  it("lets a host create a house on Free, or on the plan staff set for extra houses", async () => {
    const plain = await account();
    expect(await hostInsert(plain)).toHaveLength(1);
    expect(await failure(hostInsert(plain, "pro"))).toMatch(/plan_not_writable/);
    const extra = await account("pro");
    expect(await hostInsert(extra, "pro")).toHaveLength(1);
    expect(await failure(hostInsert(extra, "business"))).toMatch(/plan_not_writable/);
    expect(await plans(plain)).toEqual(["free"]);
    expect(await plans(extra)).toEqual(["pro"]);
  });

  it("never lets a host change a house's plan; staff and system code can", async () => {
    const id = await account("business");
    const houseId = await seedHouse(id);
    expect(await failure(hostUpdate(id, houseId, { plan: "business" }))).toMatch(
      /plan_not_writable/,
    );
    await hostUpdate(id, houseId, { name: "Casa Renombrada" });
    await handle.db.update(property).set({ plan: "pro" }).where(eq(property.id, houseId));
    expect(await plans(id)).toEqual(["pro"]);
  });

  it("refuses a third active Free house from a host, by creation or restore", async () => {
    const id = await account();
    await seedHouse(id);
    await seedHouse(id);
    const removed = await seedHouse(id, "free", true);
    expect(await failure(hostInsert(id))).toMatch(/free_limit_reached/);
    expect(
      await failure(
        hostUpdate(id, removed, {
          status: "active",
          removedAt: null,
          removedBy: null,
          purgeAfter: null,
        }),
      ),
    ).toMatch(/free_limit_reached/);
    // A Pro house is not a Free place: with extra houses on Pro, a Pro house is added.
    await handle.db.update(workspace).set({ extraPropertyPlan: "pro" }).where(eq(workspace.id, id));
    expect(await hostInsert(id, "pro")).toHaveLength(1);
    expect(await plans(id)).toEqual(["free", "free", "free", "pro"]);
  });

  it("never leaves 3 Free houses when two host requests take the last place at once", async () => {
    const id = await account();
    await seedHouse(id);
    const results = await Promise.allSettled([hostInsert(id), hostInsert(id)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const [rejected] = results.filter((result) => result.status === "rejected");
    const reason = (rejected as PromiseRejectedResult).reason as {
      message?: string;
      cause?: { message?: string };
    };
    expect(`${reason.message ?? ""} ${reason.cause?.message ?? ""}`).toMatch(/free_limit_reached/);
    expect(await plans(id)).toEqual(["free", "free"]);
  });
});
