import type { Pool, PoolClient } from "pg";
import type { DbHandle } from "@guidesk/db";
import { DB_HANDLE, REQUEST_DB_HANDLE } from "../../src/database/database.module.js";
import { PORTAL_URL, type createTestApp } from "./test-app.js";
import type { systemQuery } from "./helpers.js";

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
type Db = ReturnType<typeof systemQuery>;

/** A business access as staff would add it in A2 (spec 027), straight in the database. */
export async function addAccess(
  db: Db,
  businessId: string,
  email: string,
  role: "owner" | "cashier",
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO business_access (business_id, email, role) VALUES ($1, lower($2), $3) RETURNING id`,
    [businessId, email, role],
  );
  return rows[0]!.id;
}

/** A JSON request to `/api/v1/provider…` with the portal's origin and the caller's cookie. */
export function providerCall(
  ctx: TestApp,
  cookie: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  payload?: unknown,
) {
  return ctx.fastify.inject({
    method,
    url: `/api/v1/provider${url}`,
    headers: {
      origin: PORTAL_URL,
      cookie,
      ...(payload === undefined ? {} : { "content-type": "application/json" }),
    },
    payload: payload === undefined ? undefined : JSON.stringify(payload),
  });
}

/**
 * Counts the statements both pools run while `run` is pending, leaving out transaction control
 * and the RLS settings every request transaction starts with.
 */
export function queryCounter(ctx: TestApp) {
  const pools: Pool[] = [
    ctx.app.get<DbHandle>(DB_HANDLE).pool,
    ctx.app.get<DbHandle>(REQUEST_DB_HANDLE).pool,
  ];
  const texts: string[] = [];
  let counting = false;
  const wrapped = new WeakSet<PoolClient>();
  for (const pool of pools) {
    pool.on("acquire", (client) => {
      if (wrapped.has(client)) return;
      wrapped.add(client);
      const original = client.query.bind(client) as (...args: unknown[]) => unknown;
      (client as unknown as { query: (...args: unknown[]) => unknown }).query = (
        ...args: unknown[]
      ) => {
        if (counting) {
          const first = args[0];
          texts.push(typeof first === "string" ? first : ((first as { text?: string }).text ?? ""));
        }
        return original(...args);
      };
    });
  }
  return async (run: () => Promise<unknown>): Promise<number> => {
    texts.length = 0;
    counting = true;
    try {
      await run();
    } finally {
      counting = false;
    }
    return texts.filter(
      (text) =>
        !/^\s*(BEGIN|COMMIT|ROLLBACK|SET LOCAL)\b/i.test(text) && !text.includes("set_config("),
    ).length;
  };
}
