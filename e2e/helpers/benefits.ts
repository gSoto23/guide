import type { Page } from "@playwright/test";
import { runSql } from "./db";
import type { PublishedGuide } from "./guest";

/**
 * Spec 028 end-to-end helpers: zones of their own, businesses with offers, and points, written
 * straight to the local e2e database. The admin portal's own specs cover how staff create these;
 * the Benefits specs only need them to exist. The database outlives a run, so every write is
 * repeatable and each spec names its businesses with a tag of its own. All data is fictional.
 */

/** Oriental, Cartago: no other spec's house is there, so its zone holds only these specs' shops. */
export const BENEFITS_DISTRICT = "30101";
/** Occidental, Cartago: a zone with no business, where the guide hides Benefits (Q12). */
export const EMPTY_ZONE_DISTRICT = "30102";

function zone(slug: string, name: string, prefix: string, district: string): void {
  runSql(
    `INSERT INTO zone (slug, name, code_prefix) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING`,
    [slug, name, prefix],
  );
  runSql(
    `INSERT INTO zone_district (district_code, zone_id)
     SELECT $1::char(5), id FROM zone WHERE slug = $2
     ON CONFLICT (district_code) DO NOTHING`,
    [district, slug],
  );
}

/** The e2e zones: «Prueba Cartago» (prefix EC) and «Prueba Vacía» (EV). Safe to call again. */
export function ensureBenefitsZones(): void {
  zone("prueba-e2e-cartago", "Prueba Cartago", "EC", BENEFITS_DISTRICT);
  zone("prueba-e2e-vacia", "Prueba Vacía", "EV", EMPTY_ZONE_DISTRICT);
}

/** Open every day from 07:00 to 22:00, so «Abierto ahora» holds for most test runs. */
const LONG_HOURS = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [
    day,
    [{ open: "07:00", close: "22:00" }],
  ]),
);

export interface BusinessSeed {
  name: string;
  category: "food" | "tours" | "souvenirs";
  /** Percent off for the guest. */
  discount: number;
  conditionEs: string;
  /** A souvenir in the shop's catalog, with its price in points. */
  souvenir?: { name: string; points: number };
}

/** An active business in «Prueba Cartago» with an offer that started yesterday. */
export function seedBusiness(seed: BusinessSeed): void {
  runSql(
    `WITH b AS (
       INSERT INTO business (name, category, district_code, hours, status, address_line1)
       VALUES ($1, $2, $3, $4::jsonb, 'active', 'Frente al parque')
       RETURNING id
     ), o AS (
       INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
         host_commission_bp, condition_es, condition_en, valid_from)
       SELECT id, $5::int, 500, 300, $6::text, NULL, now() - interval '1 day' FROM b
     )
     INSERT INTO souvenir (shop_id, name, points, cost_crc)
     SELECT id, $7::text, $8::int, 1000 FROM b WHERE $7::text IS NOT NULL`,
    [
      seed.name,
      seed.category,
      BENEFITS_DISTRICT,
      JSON.stringify(LONG_HOURS),
      seed.discount * 100,
      seed.conditionEs,
      seed.souvenir?.name ?? null,
      seed.souvenir?.points ?? 1,
    ],
  );
}

/**
 * Points on a stay's live code, oldest first: positive entries are purchases, negative ones
 * redemptions. One minute apart, so the list order is fixed.
 */
export function addPoints(stayId: string, points: number[]): void {
  runSql(
    `INSERT INTO points_entry (workspace_id, benefit_code_id, points, source, created_at)
     SELECT c.workspace_id, c.id, p.points,
            CASE WHEN p.points > 0 THEN 'purchase' ELSE 'redemption' END,
            now() - make_interval(mins => (100 - p.n)::int)
     FROM benefit_code c
     CROSS JOIN unnest($2::int[]) WITH ORDINALITY AS p(points, n)
     WHERE c.stay_id = $1 AND c.revoked_at IS NULL
     ORDER BY p.n`,
    [stayId, points],
  );
}

/** Makes a signed-up account a member of another workspace, as an accepted invitation does. */
export function addMember(workspaceId: string, email: string, role: "admin" | "agent"): void {
  runSql(
    `INSERT INTO membership (workspace_id, user_id, role)
     SELECT $1::uuid, id, $3 FROM "user" WHERE lower(email) = lower($2)`,
    [workspaceId, email, role],
  );
  runSql(`UPDATE "user" SET last_workspace_id = $1 WHERE lower(email) = lower($2)`, [
    workspaceId,
    email,
  ]);
}

/** The stay link of a stay, from «Copiar enlace de estadía». */
export async function stayLink(page: Page, guide: PublishedGuide, stayId: string): Promise<string> {
  const copied = await page.request.post(`${guide.base}/share/stays/${stayId}/link`, { data: {} });
  if (!copied.ok()) throw new Error(`Stay link: ${copied.status()} ${await copied.text()}`);
  return ((await copied.json()) as { url: string }).url;
}
