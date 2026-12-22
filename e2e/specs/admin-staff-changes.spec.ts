import { expect, test } from "@playwright/test";
import { readyPlace, seedBusiness, type BenefitsPlace } from "../helpers/benefits";
import { querySql, runSql } from "../helpers/db";
import { addStay, publishGuide, uniqueEmail } from "../helpers/guest";
import { waitForSubject } from "../helpers/mailpit";
import { businessIdOf, liveCodeOf, seedPurchase } from "../helpers/provider";
import { expectNoViolations, signInAsStaff } from "../helpers/staff";

/**
 * Spec 033b (T025): staff correct one purchase's amount, cancel another and reverse a redemption
 * from «Todas las compras», each with a reason; the business's owners get an email for each, and
 * the guest's points move. Axe at 1280 and 390 px, dialogs open included. All data is fictional.
 */

/** Montevideo (UTC−3): no other spec puts houses or businesses in Uruguay. */
const CHANGES_PLACE: BenefitsPlace = {
  country: "UY",
  timeZone: "America/Montevideo",
  pin: { latitude: -34.9058, longitude: -56.1913 },
  zone: { slug: "prueba-e2e-montevideo", name: "Prueba Montevideo", prefix: "EUY" },
};

/** An active owner, who gets the change emails (FR-019). */
function activeOwner(businessId: string, email: string): void {
  runSql(
    `INSERT INTO business_access (business_id, email, role, status, activated_at)
     VALUES ($1, lower($2), 'owner', 'active', now())`,
    [businessId, email],
  );
}

/**
 * The shop's souvenir redeemed with the stay's code, as the till does it: a valid validation, the
 * redemption and its item in one statement (the totals are checked at commit).
 */
function seedRedemption(stayId: string, shopId: string): void {
  runSql(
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
     ), s AS (
       SELECT id, points, cost_crc FROM souvenir WHERE shop_id = $2 LIMIT 1
     ), r AS (
       INSERT INTO redemption (business_id, validation_id, business_access_id, points, cost_crc)
       SELECT $2, v.id, v.business_access_id, s.points, s.cost_crc FROM v, s
       RETURNING id
     )
     INSERT INTO redemption_item (redemption_id, souvenir_id) SELECT r.id, s.id FROM r, s`,
    [stayId, shopId, uniqueEmail("caja-canje")],
  );
}

function balanceOf(stayId: string): number {
  const [row] = querySql<{ balance: string }>(
    `SELECT coalesce(sum(e.points), 0) AS balance FROM points_entry e
       JOIN benefit_code c ON c.id = e.benefit_code_id
      WHERE c.stay_id = $1 AND c.revoked_at IS NULL`,
    [stayId],
  );
  return Number(row?.balance ?? 0);
}

test("staff correct, cancel and reverse in «Todas las compras» (033b T025)", async ({ page }) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const parrilla = `Parrilla Cambios ${tag}`;
  const tienda = `Tienda Cambios ${tag}`;
  const owner = uniqueEmail("duena-cambios");
  readyPlace(CHANGES_PLACE);
  seedBusiness(CHANGES_PLACE, {
    name: parrilla,
    category: "food",
    discount: 10,
    conditionEs: "En el local",
  });
  seedBusiness(CHANGES_PLACE, {
    name: tienda,
    category: "souvenirs",
    discount: 5,
    conditionEs: "En la tienda",
    souvenir: { name: `Mate de calabaza ${tag}`, points: 30 },
  });
  const parrillaId = businessIdOf(parrilla);
  const tiendaId = businessIdOf(tienda);
  activeOwner(parrillaId, owner);
  activeOwner(tiendaId, owner);

  await signInAsStaff(page, "admin-cambios");
  const guide = await publishGuide(page, { name: "Casa Cambios", place: CHANGES_PLACE });
  const stay = await addStay(page, guide, 0);
  const code = liveCodeOf(stay.id);
  // 48 + 12 points, then 30 spent at the shop.
  seedPurchase(stay.id, parrillaId, 48_000);
  seedPurchase(stay.id, parrillaId, 12_500);
  seedRedemption(stay.id, tiendaId);
  expect(balanceOf(stay.id)).toBe(30);

  // «Todas las compras» by code: both purchases.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/es/admin/purchases/all");
  await page.getByLabel("Código", { exact: true }).fill(code.toLowerCase());
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL(/\/all\?codeId=[0-9a-f-]{36}$/);
  const rows = page.locator(".list-detail-list .purchase-row");
  await expect(rows).toHaveCount(2);
  const panel = page.locator(".invoice-panel");

  // «Corregir monto»: ₡48 000 → ₡4 800, with what changes before saving.
  await rows.filter({ hasText: /₡48\s000/ }).click();
  await expect(panel).toContainText(/Monto registrado\s*₡48\s000/);
  // Spec 039 (drawing 05): Guidesk's changes are in the purchase's «…».
  const more = panel.getByRole("button", { name: "Más acciones de esta compra" });
  await more.click();
  await page.getByRole("menuitem", { name: "Corregir monto" }).click();
  const correct = page.getByRole("dialog", { name: `Corregir el monto de ${parrilla}` });
  await expect(correct).toContainText(/Monto registrado: ₡48\s000/);
  await correct.getByLabel("Monto nuevo (₡)").fill("4800");
  await expect(correct).toContainText(
    /Comisión ₡3\s840 → ₡384 · Puntos del huésped por esta compra 48 → 4/,
  );
  await correct.getByLabel("Motivo").fill("La factura dice ₡4 800.");
  await expectNoViolations(page, "correct dialog at 1280 px");
  await correct.getByRole("button", { name: "Corregir monto" }).click();
  await expect(correct).toBeHidden();
  await expect(panel).toContainText(/Monto registrado\s*₡4\s800/);
  const changes = panel.locator(".staff-changes");
  await expect(changes).toContainText(/Corregida por Guidesk: ₡48\s000 → ₡4\s800/);
  await expect(changes).toContainText("Motivo: La factura dice ₡4 800.");
  await expect(rows.filter({ hasText: /₡4\s800/ })).toContainText("Corregida");
  await waitForSubject(owner, `${parrilla}: Guidesk corrigió una compra`);
  // 30 − 44 stops at zero, with a `points_shortfall` warning (FR-005).
  expect(balanceOf(stay.id)).toBe(0);
  await expectNoViolations(page, "corrected purchase at 1280 px");

  // «Anular compra»: the ₡12 500 one.
  await rows.filter({ hasText: /₡12\s500/ }).click();
  await expect(panel).toContainText(/Monto registrado\s*₡12\s500/);
  await more.click();
  await page.getByRole("menuitem", { name: "Anular compra" }).click();
  const cancel = page.getByRole("dialog", { name: `Anular la compra de ${parrilla}` });
  await expect(cancel).toContainText("No se puede deshacer.");
  await cancel.getByLabel("Motivo").fill("Compra duplicada.");
  await cancel.getByRole("button", { name: "Anular compra" }).click();
  await expect(cancel).toBeHidden();
  await expect(changes).toContainText(/Anulada por Guidesk \(₡12\s500\)/);
  await expect(more).toHaveCount(0);
  await waitForSubject(owner, `${parrilla}: Guidesk anuló una compra`);

  // «Canjes»: the same code's redemption, reversed.
  await page
    .getByRole("navigation", { name: "Secciones de compras" })
    .getByRole("link", { name: "Canjes" })
    .click();
  await expect(page).toHaveURL(/\/all\?codeId=[0-9a-f-]{36}&kind=redemptions$/);
  await expect(page.getByRole("heading", { name: /^Canjes del código / })).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(tienda);
  await expect(rows.first()).toContainText("30 puntos");
  await expectNoViolations(page, "redemptions at 1280 px");
  await rows.first().click();
  await expect(panel.getByRole("heading", { name: "Canje" })).toBeVisible();
  await expect(panel).toContainText(`Mate de calabaza ${tag} · 30 puntos`);
  await panel.getByRole("button", { name: "Revertir canje" }).click();
  const reverse = page.getByRole("dialog", { name: `Revertir el canje en ${tienda}` });
  await expect(reverse).toContainText("Le devuelve 30 puntos al huésped");
  await reverse.getByLabel("Motivo").fill("El huésped no se llevó el mate.");
  await expectNoViolations(page, "reverse dialog at 1280 px");
  await reverse.getByRole("button", { name: "Revertir canje" }).click();
  await expect(reverse).toBeHidden();
  await expect(panel).toContainText("Revertido por Guidesk");
  await expect(panel).toContainText("Motivo: El huésped no se llevó el mate.");
  await expect(panel.getByRole("button", { name: "Revertir canje" })).toHaveCount(0);
  await expect(rows.first()).toContainText("Revertido");
  await waitForSubject(owner, `${tienda}: Guidesk revirtió un canje`);
  expect(balanceOf(stay.id)).toBe(30);

  // On a phone the panel is its own page, with a way back to the list.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".list-detail-list")).toBeHidden();
  await expectNoViolations(page, "reversed redemption at 390 px");
  await panel.getByRole("link", { name: "Volver a la lista" }).click();
  await expect(page.locator(".list-detail-list")).toBeVisible();
  await expectNoViolations(page, "redemptions at 390 px");
});
