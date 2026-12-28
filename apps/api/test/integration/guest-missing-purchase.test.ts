import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «¿Falta una compra?» (spec 028 US5, T052): a stay-link guest reports a purchase that was not
 * registered; reports are stored pending for staff, limited per code, and tied to the session's
 * stay whatever the body says (AC-SEC-003, AC-SEC-005). Fictional data in Nicaragua and El Salvador,
 * countries no other test file uses (the files share one database).
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let published: PublishedGuide;
let businessId: string;
let otherCountryBusiness: string;

const URL = "/api/v1/guest/benefits/missing-purchases";

async function stayCookie(startOffset: number): Promise<{ stayId: string; cookie: string }> {
  const stayId = await addStay(ctx, team, published.propertyId, startOffset);
  const { token } = await copyStayLink(ctx, team, published.propertyId, stayId);
  return { stayId, cookie: (await exchange(ctx, token)).cookie! };
}

const report = (cookie: string | undefined, body: Record<string, unknown>) =>
  guest(ctx, "POST", URL, {
    ...(cookie ? { cookie } : {}),
    payload: {
      publicId: published.publicId,
      businessId,
      purchaseDate: crDate(0),
      approxAmountCrc: 12_000,
      ...body,
    },
  });

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "missingpurchase");
  // Managua keeps Costa Rica's time, so the test's dates are the house's.
  const pin = { latitude: 12.13, longitude: -86.25 };
  published = await publishedGuide(ctx, team, {
    name: "Casa Managua",
    place: { country: "NI", timeZone: "America/Managua", pin },
  });
  // Far from the house: reports accept any network business of the house's country.
  businessId = await insertBusiness(db, {
    name: "Soda Granada",
    country: "NI",
    latitude: 11.93,
    longitude: -85.96,
  });
  otherCountryBusiness = await insertBusiness(db, { name: "Pupusería", country: "SV", ...pin });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("missing-purchase reports (FR-023 to FR-025)", () => {
  it("stores a valid report as pending for the session's own code", async () => {
    const { stayId, cookie } = await stayCookie(-1);
    const response = await report(cookie, { note: "  Pagué en efectivo  " });
    expect(response.statusCode, response.body).toBe(201);
    const { id } = response.json() as { id: string };
    const { rows } = await db.query<{
      status: string;
      note: string;
      stay_id: string;
      approx_amount_crc: number;
    }>(
      `SELECT r.status, r.note, c.stay_id, r.approx_amount_crc
       FROM missing_purchase_report r JOIN benefit_code c ON c.id = r.benefit_code_id
       WHERE r.id = $1`,
      [id],
    );
    expect(rows[0]).toEqual({
      status: "pending",
      note: "Pagué en efectivo",
      stay_id: stayId,
      approx_amount_crc: 12_000,
    });
  });

  it("names each field error", async () => {
    const { cookie } = await stayCookie(-1);
    const cases: [Record<string, unknown>, string, string][] = [
      [{ businessId: otherCountryBusiness }, "businessId", "business_not_in_network"],
      [{ purchaseDate: crDate(1) }, "purchaseDate", "date_in_future"],
      [{ purchaseDate: crDate(-3) }, "purchaseDate", "date_outside_code"],
      [{ approxAmountCrc: 0 }, "approxAmountCrc", "amount_out_of_range"],
      [{ approxAmountCrc: 5_000_001 }, "approxAmountCrc", "amount_out_of_range"],
      [{ note: "x".repeat(501) }, "note", "note_too_long"],
    ];
    for (const [body, field, message] of cases) {
      const response = await report(cookie, body);
      expect(response.statusCode, response.body).toBe(422);
      const fields = (response.json() as { fields: Record<string, string[]> }).fields;
      expect(fields[field]).toEqual([message]);
    }
    // Strict body: another stay's or workspace's IDs are not accepted.
    const extra = await report(cookie, { stayId: "00000000-0000-4000-8000-000000000000" });
    expect(extra.statusCode).toBe(422);
  });

  it("takes a report 30 days after checkout, refuses one after, and refuses a revoked code", async () => {
    // ADR-0017: a code works to the end of the 30th day after checkout, and so does its session.
    const { stayId, cookie } = await stayCookie(-1);
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-34),
      crDate(-30),
      stayId,
    ]);
    expect((await report(cookie, { purchaseDate: crDate(-3) })).statusCode).not.toBe(403);
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-35),
      crDate(-31),
      stayId,
    ]);
    const after = await report(cookie, { purchaseDate: crDate(-3) });
    expect(after.statusCode).toBe(403);
    expect((after.json() as { code: string }).code).toBe("not_stay_link");
    // A code revoked while the stay still works answers 409.
    const other = await stayCookie(-1);
    await db.query(`UPDATE benefit_code SET revoked_at = now() WHERE stay_id = $1`, [other.stayId]);
    const revoked = await report(other.cookie, { purchaseDate: crDate(0) });
    expect(revoked.statusCode).toBe(409);
    expect((revoked.json() as { code: string }).code).toBe("code_not_valid");
  });

  it("allows five a day per code, then twenty in all", async () => {
    const { stayId, cookie } = await stayCookie(-1);
    for (let i = 0; i < 5; i++) expect((await report(cookie, {})).statusCode).toBe(201);
    const sixth = await report(cookie, {});
    expect(sixth.statusCode).toBe(429);
    expect((sixth.json() as { code: string }).code).toBe("rate_limited");
    expect(sixth.headers["retry-after"]).toBeTruthy();

    // Fifteen more on earlier days make twenty: the next is refused for good.
    const { rows } = await db.query<{ id: string; workspace_id: string }>(
      `SELECT id, workspace_id FROM benefit_code WHERE stay_id = $1`,
      [stayId],
    );
    for (let i = 0; i < 15; i++) {
      await db.query(
        `INSERT INTO missing_purchase_report (workspace_id, benefit_code_id, business_id,
           purchase_date, approx_amount_crc) VALUES ($1, $2, $3, $4, 1000)`,
        [rows[0]!.workspace_id, rows[0]!.id, businessId, crDate(-1)],
      );
    }
    await db.query(`DELETE FROM rate_limit_bucket WHERE key = $1`, [
      `missing-report:code:${rows[0]!.id}`,
    ]);
    const limit = await report(cookie, {});
    expect(limit.statusCode).toBe(429);
    expect((limit.json() as { code: string }).code).toBe("report_limit");
  });

  it("never passes twenty when reports arrive at the same time (AC-SEC-005)", async () => {
    const { stayId, cookie } = await stayCookie(-1);
    const { rows } = await db.query<{ id: string; workspace_id: string }>(
      `SELECT id, workspace_id FROM benefit_code WHERE stay_id = $1`,
      [stayId],
    );
    for (let i = 0; i < 18; i++) {
      await db.query(
        `INSERT INTO missing_purchase_report (workspace_id, benefit_code_id, business_id,
           purchase_date, approx_amount_crc) VALUES ($1, $2, $3, $4, 1000)`,
        [rows[0]!.workspace_id, rows[0]!.id, businessId, crDate(-1)],
      );
    }
    // Five at once, within the daily limit: two fit, the other three are refused for good.
    const answers = await Promise.all(Array.from({ length: 5 }, () => report(cookie, {})));
    const codes = answers.map((answer) => answer.statusCode).sort();
    expect(codes).toEqual([201, 201, 429, 429, 429]);
    for (const answer of answers.filter((one) => one.statusCode === 429)) {
      expect((answer.json() as { code: string }).code).toBe("report_limit");
    }
    const count = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM missing_purchase_report WHERE benefit_code_id = $1`,
      [rows[0]!.id],
    );
    expect(count.rows[0]!.n).toBe(20);
  });

  it("needs the stay link: 401 without a guest cookie", async () => {
    const response = await report(undefined, {});
    expect(response.statusCode).toBe(401);
  });
});
