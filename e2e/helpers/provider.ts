import { expect, type Browser, type Page } from "@playwright/test";
import type { BenefitsPlace } from "./benefits";
import { querySql, runSql } from "./db";
import { latestCodeFor, waitForSubject } from "./mailpit";
import { uniqueEmail } from "./guest";
import { drawnPhoto } from "./photo";

/**
 * Spec 029 end-to-end helpers: business accesses as staff add them in A2 (spec 027), written
 * straight to the local e2e database, and the provider sign-in. All data is fictional.
 */

/** Nicaragua (UTC−6): no other spec puts houses or businesses there. */
export const PROVIDER_PLACE: BenefitsPlace = {
  country: "NI",
  timeZone: "America/Managua",
  pin: { latitude: 11.9344, longitude: -85.956 },
  zone: { slug: "prueba-e2e-granada", name: "Prueba Granada", prefix: "EGR" },
};

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Four symbols of a code's random part. */
export function randomPart(): string {
  return Array.from(
    { length: 4 },
    () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
  ).join("");
}

/** The newest business with this name. */
export function businessIdOf(name: string): string {
  const [row] = querySql<{ id: string }>(
    `SELECT id FROM business WHERE name = $1 ORDER BY created_at DESC LIMIT 1`,
    [name],
  );
  if (!row) throw new Error(`No business named ${name}`);
  return row.id;
}

/** A business access, pending until its first visit, as staff add it in A2. */
export function createAccess(businessId: string, email: string, role: "owner" | "cashier"): void {
  runSql(`INSERT INTO business_access (business_id, email, role) VALUES ($1, lower($2), $3)`, [
    businessId,
    email,
    role,
  ]);
}

/** The stay's live code. */
export function liveCodeOf(stayId: string): string {
  const [row] = querySql<{ code: string }>(
    `SELECT code FROM benefit_code WHERE stay_id = $1 AND revoked_at IS NULL`,
    [stayId],
  );
  if (!row) throw new Error(`No live code for stay ${stayId}`);
  return row.code;
}

/** A code for a stay that already ended: written by hand, since none is issued for it. */
export function endedCodeOf(stayId: string, place: BenefitsPlace): string {
  const code = `${place.zone.prefix}-${randomPart()}-${randomPart()}`;
  runSql(
    `INSERT INTO benefit_code (workspace_id, stay_id, zone_id, code)
     SELECT s.workspace_id, s.id, z.id, $3 FROM stay s, zone z WHERE s.id = $1 AND z.slug = $2`,
    [stayId, place.zone.slug, code],
  );
  return code;
}

/** Signs in on the provider page the gate sent the page to, with an emailed code. */
export async function signInAsAccess(page: Page, email: string): Promise<void> {
  await expect(page).toHaveURL(/\/es\/provider\/sign-in$/);
  // The gate leaves by a full page load (spec 042 FR-008): type once the page has loaded.
  await page.waitForLoadState("load");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page).toHaveURL(/\/es\/verify/);
  await waitForSubject(email, "Tu código de Guidesk");
  await page.getByLabel("Código").fill(await latestCodeFor(email));
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** A 375 px phone at the provider place with the location allowed. */
export async function locatedPhone(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
    geolocation: {
      latitude: PROVIDER_PLACE.pin.latitude,
      longitude: PROVIDER_PLACE.pin.longitude,
      accuracy: 20,
    },
    permissions: ["geolocation"],
  });
  return context.newPage();
}

/** Validates the code on a signed-in cashier's phone and registers a purchase of `total`. */
export async function registerPurchase(caja: Page, code: string, total: string): Promise<void> {
  // Spec 039: the code's page is the purchase form.
  await caja.goto(`/es/provider/validate/${code}`);
  await caja.getByLabel("Total de la compra, sin el descuento").fill(total);
  await caja
    .locator('input[type="file"]')
    .setInputFiles({ name: "recibo.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(caja) });
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
}

/**
 * A purchase of `totalCrc` at a business with the stay's live code, written as the register writes
 * it (validation, photo, purchase), for specs that only read purchases: the triggers set the
 * offer's rates and credit the host's share. `cancelled` cancels it, as the system may.
 */
export function seedPurchase(
  stayId: string,
  businessId: string,
  totalCrc: number,
  options: { cancelled?: boolean } = {},
): void {
  const [photo] = querySql<{ id: string; validation_id: string; access: string }>(
    `WITH c AS (
       SELECT id, code, workspace_id FROM benefit_code WHERE stay_id = $1 AND revoked_at IS NULL
     ), a AS (
       INSERT INTO business_access (business_id, email, role) VALUES ($2, $3, 'cashier')
       RETURNING id
     ), v AS (
       INSERT INTO code_validation (business_id, business_access_id, result, code,
         benefit_code_id, workspace_id, offer_id)
       SELECT $2, a.id, 'valid', c.code, c.id, c.workspace_id, o.id
         FROM c, a, business_offer o WHERE o.business_id = $2
       RETURNING id, business_access_id
     )
     INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, declared_type,
       declared_size, upload_key)
     SELECT gen_random_uuid(), $2, v.id, v.business_access_id, 'image/jpeg', 1000,
            'uploads/' || $2 || '/' || gen_random_uuid()
       FROM v
     RETURNING id, validation_id, business_access_id AS access`,
    [stayId, businessId, uniqueEmail("caja-semilla")],
  );
  if (!photo) throw new Error(`No live code for stay ${stayId}`);
  const [purchase] = querySql<{ id: string }>(
    `INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
       latitude, longitude, accuracy_m, device_time, registered_by)
     SELECT $1, $2, gen_random_uuid(), $3, $4, b.latitude, b.longitude, 10, now(), $5
       FROM business b WHERE b.id = $1
     RETURNING id`,
    [businessId, photo.validation_id, totalCrc, photo.id, photo.access],
  );
  if (options.cancelled && purchase) {
    runSql(`UPDATE purchase SET cancelled_at = now() WHERE id = $1`, [purchase.id]);
  }
}
