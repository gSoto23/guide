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
