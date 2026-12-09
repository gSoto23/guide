import { randomUUID } from "node:crypto";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { PORTAL_URL, type createTestApp } from "./test-app.js";

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
type SystemDb = ReturnType<typeof systemQuery>;

/** Moves the session's last strong sign-in: its method and how long ago (spec 027 research R2). */
export async function setAssurance(
  db: SystemDb,
  email: string,
  method: string,
  age: string,
): Promise<void> {
  await db.query(
    `UPDATE session_assurance SET method = $1, strong_auth_at = now() - $2::interval
      WHERE user_id = (SELECT id FROM "user" WHERE email = $3)`,
    [method, age, email],
  );
}

/**
 * A signed-in staff member (fictional). With a passkey, the session's last confirmation is a
 * passkey one minute ago unless `age` says otherwise.
 */
export async function staffAccount(
  ctx: TestApp,
  db: SystemDb,
  options: { passkey: boolean; age?: string },
): Promise<{ email: string; cookie: string; userId: string }> {
  const email = uniqueEmail("staff");
  const cookie = await signIn(ctx, email);
  const { rows } = await db.query<{ id: string }>(
    `UPDATE "user" SET is_staff = true WHERE email = $1 RETURNING id`,
    [email],
  );
  if (options.passkey) {
    await db.query(
      `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       VALUES ($1, 'test-key', $2, $1, 0, 'singleDevice', false)`,
      [randomUUID(), rows[0]!.id],
    );
    await setAssurance(db, email, "passkey", options.age ?? "1 minute");
  }
  return { email, cookie, userId: rows[0]!.id };
}

/** A JSON request with the portal's origin and the caller's cookie. */
export function adminCall(
  ctx: TestApp,
  cookie: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  payload?: unknown,
  headers: Record<string, string> = {},
) {
  return ctx.fastify.inject({
    method,
    url: `/api/v1/admin${url}`,
    // Fastify refuses a JSON content type with an empty body, as the portal never sends one.
    headers: {
      origin: PORTAL_URL,
      cookie,
      ...(payload === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    payload: payload === undefined ? undefined : JSON.stringify(payload),
  });
}

/** A minimal fictional business in La Fortuna, for tests about its offers, accesses or photos. */
export async function minimalBusiness(
  ctx: TestApp,
  db: SystemDb,
  cookie: string,
  name: string,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM zone WHERE slug = 'la-fortuna'`);
  const response = await adminCall(ctx, cookie, "POST", "/businesses", {
    name,
    category: "food",
    zoneId: rows[0]!.id,
    contractSignedOn: null,
    address: null,
    pin: null,
    hours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    links: { instagram: null, tiktok: null, website: null },
    booking: { enabled: false, whatsapp: null, asksTime: false, asksParty: false },
  });
  if (response.statusCode !== 201) throw new Error(response.body);
  return response.json<{ id: string }>().id;
}
