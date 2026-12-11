import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ProviderInvoiceUpload,
  ProviderMe,
  ProviderPurchaseView,
  ProviderValidationView,
} from "@guidesk/contracts";
import type { LocalObjectStorage } from "@guidesk/integrations";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertZone, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 029 role matrix (T057; contracts/provider-api.md, SC-004, AC-SEC-001, AC-SEC-003,
 * AC-SEC-010): every provider route for the Dueño and the Caja of the business, an access of
 * another business, a removed access, a host and staff without access (`404`, never `403`), and
 * a guest without a session (`401`). Fictional houses and businesses in Venezuela, where no other
 * test file puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house = "";
let soda = "";
let tienda = "";
let souvenirId = "";

const CARACAS = "America/Caracas";
const MERIDA = { latitude: 8.5897, longitude: -71.1561 };
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);

type Method = "GET" | "POST" | "PATCH";
const OUTSIDERS = ["otherBusiness", "removed", "host", "staff", "guest"] as const;
const outsiders: Record<(typeof OUTSIDERS)[number], string> = {
  otherBusiness: "",
  removed: "",
  host: "",
  staff: "",
  guest: "",
};

interface Insider {
  cookie: string;
  businessId: string;
}

function dayIn(timeZone: string, offset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 24 * 60 * 60 * 1000));
}

function previousMonth(): string {
  const [year, month] = dayIn(CARACAS, 0).split("-").map(Number) as [number, number];
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

async function newCode(points = 0): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, house, {
    checkInDate: dayIn(CARACAS, -1),
    checkoutDate: dayIn(CARACAS, 3),
  });
  const code = (await liveCode(db, stayId))!;
  if (points > 0) {
    await db.query(
      `INSERT INTO points_entry (workspace_id, benefit_code_id, points, source)
       SELECT workspace_id, id, $2, 'purchase' FROM benefit_code WHERE code = $1`,
      [code, points],
    );
  }
  return code;
}

async function insider(businessId: string, role: "owner" | "cashier", prefix: string) {
  const email = uniqueEmail(prefix);
  await addAccess(db, businessId, email, role);
  return { cookie: await signIn(ctx, email), businessId } satisfies Insider;
}

const call = (who: Insider, method: Method, path: string, payload?: unknown) =>
  providerCall(ctx, who.cookie, method, `/businesses/${who.businessId}${path}`, payload);

/** The call answers `status` to the insider. */
async function allowed(
  who: Insider,
  method: Method,
  path: string,
  status: number,
  payload?: unknown,
) {
  const response = await call(who, method, path, payload);
  expect(response.statusCode, `${method} ${path}: ${response.body}`).toBe(status);
  return response;
}

/** Every outsider gets `404` on the business's route, and a guest without a session `401`. */
async function refusedToOutsiders(
  businessId: string,
  method: Method,
  path: string,
  payload?: unknown,
) {
  for (const who of OUTSIDERS) {
    const response = await providerCall(
      ctx,
      outsiders[who],
      method,
      `/businesses/${businessId}${path}`,
      payload,
    );
    expect(response.statusCode, `${who} ${method} ${path}`).toBe(who === "guest" ? 401 : 404);
  }
}

async function validation(who: Insider, code?: string): Promise<string> {
  const response = await allowed(who, "POST", "/validations", 201, {
    code: code ?? (await newCode()),
  });
  return response.json<ProviderValidationView>().validationId;
}

function photoBody(validationId: string) {
  return { validationId, contentType: "image/jpeg", size: JPEG.length };
}

async function uploaded(who: Insider, validationId: string): Promise<string> {
  const response = await allowed(who, "POST", "/invoice-photos", 201, photoBody(validationId));
  const body = response.json<ProviderInvoiceUpload>();
  const storage = ctx.app.get<LocalObjectStorage>(OBJECT_STORAGE);
  await storage.acceptUpload(body.upload.fields, { contentType: "image/jpeg", bytes: JPEG });
  return body.photoId;
}

function purchaseBody(validationId: string, photoId: string) {
  return {
    validationId,
    sendId: randomUUID(),
    photoId,
    totalCrc: 12_000,
    ...MERIDA,
    accuracyM: 15,
    deviceTime: new Date().toISOString(),
  };
}

async function purchased(who: Insider): Promise<string> {
  const validationId = await validation(who);
  const photoId = await uploaded(who, validationId);
  const response = await allowed(
    who,
    "POST",
    "/purchases",
    201,
    purchaseBody(validationId, photoId),
  );
  return response.json<ProviderPurchaseView>().purchaseId;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "provacceso");
  await insertZone(db, "merida-029", "Mérida", "MER", MERIDA, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Posada Mérida Prueba', ARRAY['es'], 'ready', 'manual', 'VE', $2, $3, $4, $5)
     RETURNING id`,
    [team.workspaceId, CARACAS, MERIDA.latitude, MERIDA.longitude, team.owner.userId],
  );
  house = rows[0]!.id;
  const inMerida = { country: "VE", latitude: 8.59, longitude: -71.15 };
  soda = await insertBusiness(db, { name: "Arepera Mérida", ...inMerida });
  tienda = await insertBusiness(db, {
    name: "Tienda Mérida",
    category: "souvenirs",
    discountBp: null,
    ...inMerida,
  });
  const other = await insertBusiness(db, { name: "Heladería Mérida", ...inMerida });
  const souvenir = await db.query<{ id: string }>(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc, active)
     VALUES ($1, 'Ruana', 30, 4000, true) RETURNING id`,
    [tienda],
  );
  souvenirId = souvenir.rows[0]!.id;

  const otherEmail = uniqueEmail("dueno-ajeno");
  await addAccess(db, other, otherEmail, "owner");
  outsiders.otherBusiness = await signIn(ctx, otherEmail);
  // One person removed from both businesses (FR-039): the rows stay, the access is gone.
  const removedEmail = uniqueEmail("caja-quitada");
  for (const businessId of [soda, tienda]) {
    const accessId = await addAccess(db, businessId, removedEmail, "cashier");
    await db.query(
      `UPDATE business_access SET status = 'removed', removed_at = now() WHERE id = $1`,
      [accessId],
    );
  }
  outsiders.removed = await signIn(ctx, removedEmail);
  outsiders.host = team.owner.cookie;
  outsiders.staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
  outsiders.guest = "";
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("provider role matrix (SC-004, AC-SEC-001, AC-SEC-003, AC-SEC-010)", () => {
  it("me: each signed-in person sees only their own accesses; a guest gets 401", async () => {
    const dueno = await insider(soda, "owner", "dueno-me-matriz");
    const me = async (cookie: string) => {
      const response = await providerCall(ctx, cookie, "GET", "/me");
      return { status: response.statusCode, body: response.json<ProviderMe>() };
    };
    const own = await me(dueno.cookie);
    expect(own.status).toBe(200);
    expect(own.body.accesses.map((item) => item.businessId)).toEqual([soda]);
    const foreign = await me(outsiders.otherBusiness);
    expect(foreign.body.accesses.map((item) => item.businessName)).toEqual(["Heladería Mérida"]);
    for (const who of ["removed", "host", "staff"] as const) {
      const response = await me(outsiders[who]);
      expect([who, response.status, response.body.accesses]).toEqual([who, 200, []]);
    }
    expect((await providerCall(ctx, outsiders.guest, "GET", "/me")).statusCode).toBe(401);
  });

  it("business, welcome, validation, photos, purchases, Compras, past days and the invoice", async () => {
    const dueno = await insider(soda, "owner", "dueno-matriz");
    const caja = await insider(soda, "cashier", "caja-matriz");

    await refusedToOutsiders(soda, "GET", "");
    await allowed(dueno, "GET", "", 200);
    await allowed(caja, "GET", "", 200);

    await refusedToOutsiders(soda, "POST", "/welcome");
    await allowed(dueno, "POST", "/welcome", 204);
    await allowed(caja, "POST", "/welcome", 204);

    await refusedToOutsiders(soda, "POST", "/validations", { code: await newCode() });
    const forCaja = await validation(caja);
    const forDueno = await validation(dueno);

    await refusedToOutsiders(soda, "GET", `/validations/${forCaja}`);
    await allowed(caja, "GET", `/validations/${forCaja}`, 200);
    await allowed(dueno, "GET", `/validations/${forCaja}`, 200);

    await refusedToOutsiders(soda, "POST", "/invoice-photos", photoBody(forCaja));
    const cajaPhoto = await uploaded(caja, forCaja);
    const duenoPhoto = await uploaded(dueno, forDueno);

    await refusedToOutsiders(soda, "POST", "/purchases", purchaseBody(forCaja, cajaPhoto));
    const cajas = (
      await allowed(caja, "POST", "/purchases", 201, purchaseBody(forCaja, cajaPhoto))
    ).json<ProviderPurchaseView>().purchaseId;
    const duenos = (
      await allowed(dueno, "POST", "/purchases", 201, purchaseBody(forDueno, duenoPhoto))
    ).json<ProviderPurchaseView>().purchaseId;

    await refusedToOutsiders(soda, "GET", "/purchases");
    await allowed(caja, "GET", "/purchases", 200);
    await allowed(dueno, "GET", "/purchases", 200);
    // Another day is the Dueño's: a Caja reads the business's today only (FR-035, AC-SEC-002).
    const today = `/purchases?day=${dayIn(CARACAS, 0)}`;
    const yesterday = `/purchases?day=${dayIn(CARACAS, -1)}`;
    await refusedToOutsiders(soda, "GET", yesterday);
    await allowed(caja, "GET", today, 200);
    await allowed(caja, "GET", yesterday, 404);
    await allowed(caja, "GET", `/purchases?day=${dayIn(CARACAS, -40)}`, 404);
    await allowed(dueno, "GET", yesterday, 200);

    await db.query(`UPDATE invoice_photo SET status = 'ready', object_key = $2 WHERE id = $1`, [
      cajaPhoto,
      `media/${soda}/${cajaPhoto}/large.webp`,
    ]);
    const invoice = `/purchases/${cajas}/invoice`;
    await refusedToOutsiders(soda, "GET", invoice);
    await allowed(caja, "GET", invoice, 302);
    await allowed(dueno, "GET", invoice, 302);
    // An invoice from before the running month is the Dueño's too.
    await db.query(
      `UPDATE purchase SET device_time = date_trunc('month', now()) - interval '2 days'
       WHERE id = $1`,
      [cajas],
    );
    await allowed(caja, "GET", invoice, 404);
    await allowed(dueno, "GET", invoice, 302);
    await db.query(`UPDATE purchase SET device_time = now() WHERE id = $1`, [cajas]);

    // Corrections: one's own as Caja, anyone's as Dueño; never another's as Caja.
    await refusedToOutsiders(soda, "PATCH", `/purchases/${cajas}`, { totalCrc: 11_000 });
    await allowed(caja, "PATCH", `/purchases/${cajas}`, 200, { totalCrc: 11_000 });
    await allowed(dueno, "PATCH", `/purchases/${cajas}`, 200, { totalCrc: 10_500 });
    await allowed(caja, "PATCH", `/purchases/${duenos}`, 404, { totalCrc: 9_000 });

    await refusedToOutsiders(soda, "POST", `/purchases/${cajas}/cancel`);
    await allowed(caja, "POST", `/purchases/${duenos}/cancel`, 404);
    await allowed(caja, "POST", `/purchases/${cajas}/cancel`, 200);
    await allowed(dueno, "POST", `/purchases/${await purchased(caja)}/cancel`, 200);
    await allowed(dueno, "POST", `/purchases/${duenos}/cancel`, 200);
  });

  it("souvenirs and redemptions at the shop", async () => {
    const dueno = await insider(tienda, "owner", "dueno-tienda-matriz");
    const caja = await insider(tienda, "cashier", "caja-tienda-matriz");
    const forCaja = await validation(caja, await newCode(60));
    const forDueno = await validation(dueno, await newCode(60));

    const catalog = `/souvenirs?validationId=${forCaja}`;
    await refusedToOutsiders(tienda, "GET", catalog);
    await allowed(caja, "GET", catalog, 200);
    await allowed(dueno, "GET", catalog, 200);

    const redeem = (validationId: string) => ({ validationId, souvenirIds: [souvenirId] });
    await refusedToOutsiders(tienda, "POST", "/redemptions", redeem(forCaja));
    await allowed(caja, "POST", "/redemptions", 201, redeem(forCaja));
    await allowed(dueno, "POST", "/redemptions", 201, redeem(forDueno));
  });

  it("statement: the Dueño's only, every month (founder decision, 2026-12-10)", async () => {
    const dueno = await insider(soda, "owner", "dueno-estado-matriz");
    const caja = await insider(soda, "cashier", "caja-estado-matriz");
    const past = `/statement?month=${previousMonth()}`;

    await refusedToOutsiders(soda, "GET", "/statement");
    await allowed(caja, "GET", "/statement", 404);
    await allowed(dueno, "GET", "/statement", 200);

    // Spec 031 (FR-044): a closed month shows its issued statement, here a zero one.
    await db.query(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc, commission_crc,
         credits_crc, total_crc, invoice_reference, status, due_on, paid_on, paid_method)
       VALUES ($1, $2, 0, 0, 0, 0, 0, 'SIM-' || replace($2, '-', '') || '-000001', 'paid',
         current_date, current_date, 'none')
       ON CONFLICT DO NOTHING`,
      [soda, previousMonth()],
    );
    await refusedToOutsiders(soda, "GET", past);
    await allowed(caja, "GET", past, 404);
    await allowed(dueno, "GET", past, 200);

    await refusedToOutsiders(soda, "GET", "/statement/months");
    await allowed(caja, "GET", "/statement/months", 404);
    await allowed(dueno, "GET", "/statement/months", 200);
  });
});
