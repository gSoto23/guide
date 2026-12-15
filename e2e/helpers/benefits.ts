import type { Page } from "@playwright/test";
import { runSql } from "./db";
import type { PublishedGuide } from "./guest";

/**
 * Spec 028 end-to-end helpers: places and zones of their own, businesses with offers, and points,
 * written straight to the local e2e database. The admin portal's own specs cover how staff create
 * these; the Benefits specs only need them to exist. The database outlives a run, so every write is
 * repeatable and each spec names its businesses with a tag of its own. All data is fictional.
 */

/**
 * Where one Benefits spec's house and businesses are (spec 028 FR-007, FR-011): a country no other
 * spec uses, so the businesses a guest sees near the house, and in «Todo el país», are that spec's
 * own; its UTC−6 time zone keeps the helpers' Costa Rica days right. The zone is a 5 km circle
 * around the house, so the house's codes carry the zone's prefix.
 */
export interface BenefitsPlace {
  country: string;
  timeZone: string;
  pin: { latitude: number; longitude: number };
  zone: { slug: string; name: string; prefix: string };
}

export const GUIDE_PLACE: BenefitsPlace = {
  country: "GT",
  timeZone: "America/Guatemala",
  pin: { latitude: 14.5586, longitude: -90.7295 },
  zone: { slug: "prueba-e2e-antigua", name: "Prueba Antigua", prefix: "EAG" },
};

export const HOST_PLACE: BenefitsPlace = {
  country: "HN",
  timeZone: "America/Tegucigalpa",
  pin: { latitude: 14.8406, longitude: -89.1559 },
  zone: { slug: "prueba-e2e-copan", name: "Prueba Copán", prefix: "ECP" },
};

export const POINTS_PLACE: BenefitsPlace = {
  country: "SV",
  timeZone: "America/El_Salvador",
  pin: { latitude: 13.9381, longitude: -89.0278 },
  zone: { slug: "prueba-e2e-suchitoto", name: "Prueba Suchitoto", prefix: "ESU" },
};

/** Mérida, Mexico: Analítica's house and businesses (spec 032c T014). */
export const ANALYTICS_PLACE: BenefitsPlace = {
  country: "MX",
  timeZone: "America/Merida",
  pin: { latitude: 20.9674, longitude: -89.5926 },
  zone: { slug: "prueba-e2e-merida", name: "Prueba Mérida", prefix: "EMR" },
};

/** Belize: no spec adds a business there, so a house there has no Benefits (Q12). */
export const EMPTY_PLACE = {
  country: "BZ",
  timeZone: "America/Belize",
  pin: { latitude: 17.5046, longitude: -88.1962 },
};

/**
 * Readies a spec's place: its zone (safe to call again), and the businesses earlier runs left in
 * its country taken out of the network, so the list shows this run's own.
 */
export function readyPlace(place: BenefitsPlace): void {
  runSql(
    `INSERT INTO zone (slug, name, code_prefix, center_latitude, center_longitude, radius_km)
     VALUES ($1, $2, $3, $4, $5, 5) ON CONFLICT (slug) DO NOTHING`,
    [place.zone.slug, place.zone.name, place.zone.prefix, place.pin.latitude, place.pin.longitude],
  );
  runSql(`UPDATE business SET status = 'out' WHERE country = $1 AND status <> 'out'`, [
    place.country,
  ]);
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
  /** Part of the demo network (spec 031b): only demo workspaces' guests see it. */
  demo?: boolean;
}

/**
 * An active business in a spec's place, `meters` north of the house (300 m unless given), with an
 * offer that started yesterday.
 */
export function seedBusiness(place: BenefitsPlace, seed: BusinessSeed, meters = 300): void {
  runSql(
    `WITH b AS (
       INSERT INTO business (name, category, country, latitude, longitude, hours, status,
         address_line1, demo)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'active', 'Frente al parque', $11::boolean)
       RETURNING id
     ), o AS (
       INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
         host_commission_bp, condition_es, condition_en, valid_from)
       SELECT id, $7::int, 500, 300, $8::text, NULL, now() - interval '1 day' FROM b
     )
     INSERT INTO souvenir (shop_id, name, points, cost_crc)
     SELECT id, $9::text, $10::int, 1000 FROM b WHERE $9::text IS NOT NULL`,
    [
      seed.name,
      seed.category,
      place.country,
      // About 111 km a degree of latitude.
      place.pin.latitude + meters / 111_000,
      place.pin.longitude,
      JSON.stringify(LONG_HOURS),
      seed.discount * 100,
      seed.conditionEs,
      seed.souvenir?.name ?? null,
      seed.souvenir?.points ?? 1,
      seed.demo ?? false,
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
