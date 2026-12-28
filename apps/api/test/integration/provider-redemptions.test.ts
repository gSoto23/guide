import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ProviderBusiness,
  ProviderPurchases,
  ProviderRedemptionResult,
  ProviderSouvenirs,
  ProviderValidationView,
} from "@guidesk/contracts";
import { insertBusiness, insertZone, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 029 US5 (T047; FR-030 to FR-032, AC-SEC-008): a souvenir shop's catalog with the code's
 * balance, a redemption that copies the souvenirs and debits the points, never below zero, once
 * per validation, and the refusals. Fictional houses and shops in Uruguay, where no other test
 * file puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house = "";
let tienda = "";
let otraTienda = "";
let parrilla = "";
let fonda = "";
let platoFonda = "";
let taza = "";
let hamaca = "";
let mate = "";
let guardada = "";
let ajena = "";

const MONTEVIDEO = "America/Montevideo";
const COLONIA = { latitude: -34.4714, longitude: -57.8442 };

function dayIn(timeZone: string, offset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 24 * 60 * 60 * 1000));
}

/** A live code with these points already in its ledger. */
async function codeWith(points: number): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, house, {
    checkInDate: dayIn(MONTEVIDEO, -1),
    checkoutDate: dayIn(MONTEVIDEO, 3),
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

async function balanceOf(code: string): Promise<number> {
  const { rows } = await db.query<{ balance: string }>(
    `SELECT coalesce(sum(e.points), 0) AS balance
     FROM points_entry e JOIN benefit_code c ON c.id = e.benefit_code_id WHERE c.code = $1`,
    [code],
  );
  return Number(rows[0]!.balance);
}

interface Access {
  accessId: string;
  cookie: string;
  businessId: string;
}

async function access(businessId: string, prefix: string): Promise<Access> {
  const email = uniqueEmail(prefix);
  const accessId = await addAccess(db, businessId, email, "cashier");
  return { accessId, cookie: await signIn(ctx, email), businessId };
}

const call = (who: Access, method: "GET" | "POST", path: string, payload?: unknown) =>
  providerCall(ctx, who.cookie, method, `/businesses/${who.businessId}${path}`, payload);

async function validated(who: Access, code: string): Promise<string> {
  const response = await call(who, "POST", "/validations", { code });
  expect(response.statusCode, response.body).toBe(201);
  return response.json<ProviderValidationView>().validationId;
}

async function souvenir(shopId: string, name: string, points: number, cost: number, active = true) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc, active) VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [shopId, name, points, cost, active],
  );
  return rows[0]!.id;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "provcanje");
  await insertZone(db, "colonia-029", "Colonia", "COL", COLONIA, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Colonia Prueba', ARRAY['es'], 'ready', 'manual', 'UY', $2, $3, $4, $5)
     RETURNING id`,
    [team.workspaceId, MONTEVIDEO, COLONIA.latitude, COLONIA.longitude, team.owner.userId],
  );
  house = rows[0]!.id;
  const inColonia = { country: "UY", latitude: -34.47, longitude: -57.84 };
  const shop = { category: "souvenirs" as const, discountBp: null, ...inColonia };
  tienda = await insertBusiness(db, { name: "Tienda Colonia", ...shop });
  otraTienda = await insertBusiness(db, { name: "Artesanías Colonia", ...shop });
  parrilla = await insertBusiness(db, { name: "Parrilla Colonia", ...inColonia });
  taza = await souvenir(tienda, "Taza", 40, 2000);
  hamaca = await souvenir(tienda, "Hamaca", 200, 9000);
  mate = await souvenir(tienda, "Mate", 60, 3000);
  guardada = await souvenir(tienda, "Camiseta", 30, 1500, false);
  ajena = await souvenir(otraTienda, "Llavero", 10, 500);
  // A food business with an active souvenir, as if its category had changed after it got one.
  fonda = await insertBusiness(db, { name: "Fonda Colonia", ...inColonia });
  platoFonda = await souvenir(fonda, "Plato", 20, 1000);
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("GET …/souvenirs (FR-030)", () => {
  it("lists only the shop's active souvenirs, by points, with the code's balance", async () => {
    const caja = await access(tienda, "caja-catalogo");
    const code = await codeWith(120);
    const validationId = await validated(caja, code);
    const response = await call(caja, "GET", `/souvenirs?validationId=${validationId}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<ProviderSouvenirs>();
    expect(body.balance).toBe(120);
    expect(body.validUntil).toBe(dayIn(MONTEVIDEO, 33));
    expect(body.souvenirs).toEqual([
      { souvenirId: taza, name: "Taza", points: 40, imageUrl: null },
      { souvenirId: mate, name: "Mate", points: 60, imageUrl: null },
      { souvenirId: hamaca, name: "Hamaca", points: 200, imageUrl: null },
    ]);
    expect(JSON.stringify(body)).not.toContain(guardada);
    expect(JSON.stringify(body)).not.toContain(ajena);
  });

  it("refuses a business without souvenirs and another business's validation", async () => {
    const parrillero = await access(parrilla, "caja-parrilla");
    const validationId = await validated(parrillero, await codeWith(50));
    const response = await call(parrillero, "GET", `/souvenirs?validationId=${validationId}`);
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ code: string }>().code).toBe("not_a_shop");

    const caja = await access(tienda, "caja-ajena");
    const other = await call(caja, "GET", `/souvenirs?validationId=${validationId}`);
    expect(other.statusCode, other.body).toBe(404);
  });
});

describe("redemption points (FR-030; founder decision, 2026-12-10)", () => {
  it("are «souvenirs» businesses only, even when another business has an active souvenir", async () => {
    const cajero = await access(fonda, "caja-fonda");
    const code = await codeWith(100);
    const validation = await call(cajero, "POST", "/validations", { code });
    expect(validation.statusCode, validation.body).toBe(201);
    // No balance on the result, so the panel offers no «Canjear puntos».
    expect(validation.json<ProviderValidationView>().balance).toBeNull();
    const { validationId } = validation.json<ProviderValidationView>();

    const business = await call(cajero, "GET", "");
    expect(business.json<ProviderBusiness>().isShop).toBe(false);
    const catalog = await call(cajero, "GET", `/souvenirs?validationId=${validationId}`);
    expect(catalog.statusCode, catalog.body).toBe(409);
    expect(catalog.json<{ code: string }>().code).toBe("not_a_shop");
    const redeemed = await call(cajero, "POST", "/redemptions", {
      validationId,
      souvenirIds: [platoFonda],
    });
    expect(redeemed.statusCode, redeemed.body).toBe(409);
    expect(redeemed.json<{ code: string }>().code).toBe("not_a_shop");
    expect(await balanceOf(code)).toBe(100);

    // A «souvenirs» business with an active souvenir is one.
    const caja = await access(tienda, "caja-tienda-punto");
    expect((await call(caja, "GET", "")).json<ProviderBusiness>().isShop).toBe(true);
  });
});

describe("POST …/redemptions (FR-031, FR-032, AC-SEC-008)", () => {
  it("copies the souvenirs, debits the points and returns the new balance", async () => {
    const caja = await access(tienda, "caja-canje");
    const code = await codeWith(120);
    const validationId = await validated(caja, code);
    const response = await call(caja, "POST", "/redemptions", {
      validationId,
      souvenirIds: [mate, taza],
    });
    expect(response.statusCode, response.body).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<ProviderRedemptionResult>();
    // What Guidesk pays the shop is stored, not shown (founder decision, 2026-12-10).
    expect(body).not.toHaveProperty("costCrc");
    expect(body).toMatchObject({
      points: 100,
      balance: 20,
      items: [
        { name: "Taza", points: 40 },
        { name: "Mate", points: 60 },
      ],
    });
    expect(await balanceOf(code)).toBe(20);
    const { rows } = await db.query<{
      code: string;
      business_access_id: string;
      name: string;
      points: number;
      cost_crc: number;
    }>(
      `SELECT r.code, r.business_access_id, i.name, i.points, i.cost_crc
       FROM redemption r JOIN redemption_item i ON i.redemption_id = r.id
       WHERE r.id = $1 ORDER BY i.points`,
      [body.redemptionId],
    );
    expect(rows).toEqual([
      { code, business_access_id: caja.accessId, name: "Taza", points: 40, cost_crc: 2000 },
      { code, business_access_id: caja.accessId, name: "Mate", points: 60, cost_crc: 3000 },
    ]);

    // The validation now says it was redeemed, and a second redemption is refused.
    const view = await call(caja, "GET", `/validations/${validationId}`);
    expect(view.json<ProviderValidationView>().redemption).toEqual({
      redemptionId: body.redemptionId,
      points: 100,
    });
    const again = await call(caja, "POST", "/redemptions", { validationId, souvenirIds: [taza] });
    expect(again.statusCode, again.body).toBe(409);
    expect(again.json<{ code: string }>().code).toBe("already_redeemed");
    // Spec 039: Compras' «Canjes» lists it for the Caja too, with what the guest took and no cost.
    const day = await call(caja, "GET", "/purchases");
    expect(day.statusCode, day.body).toBe(200);
    const listed = day
      .json<ProviderPurchases>()
      .redemptions.find((item) => item.redemptionId === body.redemptionId);
    expect(listed).toEqual({
      redemptionId: body.redemptionId,
      code,
      createdAt: expect.any(String),
      points: 100,
      items: [
        { name: "Taza", points: 40 },
        { name: "Mate", points: 60 },
      ],
    });
    // Another shop's day lists none of it.
    const other = await access(otraTienda, "caja-otra-canjes");
    const otherDay = (await call(other, "GET", "/purchases")).json<ProviderPurchases>();
    expect(otherDay.redemptions.map((item) => item.redemptionId)).not.toContain(body.redemptionId);
  });

  it("refuses more points than the code has, and souvenirs that are not on sale here", async () => {
    const caja = await access(tienda, "caja-no-alcanza");
    const code = await codeWith(150);
    const validationId = await validated(caja, code);
    const cases: Array<[string[], string]> = [
      [[hamaca], "not_enough_points"],
      [[ajena], "souvenir_unavailable"],
      [[guardada], "souvenir_unavailable"],
      [[taza, randomUUID()], "souvenir_unavailable"],
    ];
    for (const [souvenirIds, refusal] of cases) {
      const response = await call(caja, "POST", "/redemptions", { validationId, souvenirIds });
      expect(response.statusCode, `${refusal} ${response.body}`).toBe(409);
      expect(response.json<{ code: string }>().code).toBe(refusal);
    }
    const repeated = await call(caja, "POST", "/redemptions", {
      validationId,
      souvenirIds: [taza, taza],
    });
    expect(repeated.statusCode).toBe(422);
    expect(await balanceOf(code)).toBe(150);

    const parrillero = await access(parrilla, "caja-parrilla-canje");
    const theirs = await validated(parrillero, code);
    const notShop = await call(parrillero, "POST", "/redemptions", {
      validationId: theirs,
      souvenirIds: [taza],
    });
    expect(notShop.statusCode, notShop.body).toBe(409);
    expect(notShop.json<{ code: string }>().code).toBe("not_a_shop");
  });

  it("never goes below zero with two redemptions at once", async () => {
    const code = await codeWith(250);
    const [first, second] = [
      await access(tienda, "caja-a-la-vez-1"),
      await access(tienda, "caja-a-la-vez-2"),
    ];
    const [one, two] = [await validated(first, code), await validated(second, code)];
    const responses = await Promise.all([
      call(first, "POST", "/redemptions", { validationId: one, souvenirIds: [hamaca] }),
      call(second, "POST", "/redemptions", { validationId: two, souvenirIds: [hamaca] }),
    ]);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 409]);
    const refused = responses.find((response) => response.statusCode === 409)!;
    expect(refused.json<{ code: string }>().code).toBe("not_enough_points");
    expect(await balanceOf(code)).toBe(50);
  });

  it("refuses a validation older than 24 hours", async () => {
    const caja = await access(tienda, "caja-vencida");
    const validationId = await validated(caja, await codeWith(100));
    await db.query(
      `UPDATE code_validation SET created_at = now() - interval '25 hours' WHERE id = $1`,
      [validationId],
    );
    const catalog = await call(caja, "GET", `/souvenirs?validationId=${validationId}`);
    expect(catalog.statusCode, catalog.body).toBe(409);
    expect(catalog.json<{ code: string }>().code).toBe("validation_expired");
    const response = await call(caja, "POST", "/redemptions", {
      validationId,
      souvenirIds: [taza],
    });
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ code: string }>().code).toBe("validation_expired");
  });
});
