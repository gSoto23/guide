import { expect, type Browser, type Page } from "@playwright/test";
import type { BenefitsPlace } from "./benefits";
import { querySql, runSql } from "./db";
import { latestCodeFor, waitForSubject } from "./mailpit";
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
  await page.getByLabel("Tu email").fill(email);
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
  await caja.goto(`/es/provider/validate/${code}`);
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await caja.getByLabel("Monto total, antes del descuento").fill(total);
  await caja
    .locator('input[type="file"]')
    .setInputFiles({ name: "factura.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(caja) });
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
}
