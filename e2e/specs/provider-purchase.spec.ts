import { expect, test, type Browser } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { drawnPhoto } from "../helpers/photo";
import {
  businessIdOf,
  createAccess,
  liveCodeOf,
  PROVIDER_PLACE,
  signInAsAccess,
} from "../helpers/provider";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 029 US3 (T041): the cashier registers a purchase with the total, the receipt photo and the
 * phone's location, on the validation's own page (spec 039: the code and the purchase together);
 * the guest's «Mis puntos» names the business and the amount; Compras shows it with the day's
 * total, and it is corrected and cancelled within 30 minutes. Without the location, «Registrar
 * compra» stays blocked. All data is fictional.
 */

async function phone(browser: Browser, located: boolean) {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
    ...(located
      ? {
          geolocation: {
            latitude: PROVIDER_PLACE.pin.latitude,
            longitude: PROVIDER_PLACE.pin.longitude,
            accuracy: 15,
          },
          permissions: ["geolocation"],
        }
      : {}),
  });
  return context.newPage();
}

test("a purchase with photo and location, Mis puntos, correction and cancellation (T041)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Comedor Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const email = uniqueEmail("caja-compra");
  createAccess(businessIdOf(name), email, "cashier");

  await signIn(page, uniqueEmail("anfitrion-compra"));
  const guide = await publishGuide(page, { name: "Casa Laguna", place: PROVIDER_PLACE });
  const stay = await addStay(page, guide, 0);
  const code = liveCodeOf(stay.id);

  // Validate: the code and its purchase are one page.
  const caja = await phone(browser, true);
  await caja.goto(`/v/${code}`);
  await signInAsAccess(caja, email);
  await expect(caja.getByText("Código válido")).toBeVisible();
  await expect(caja.getByRole("heading", { name: "Registrar compra", level: 1 })).toBeAttached();
  await expect(caja.getByText(code)).toBeVisible();
  await expect(caja.getByText("Descuento", { exact: true })).toBeVisible();
  await expect(caja.getByText("Lista", { exact: true })).toBeVisible();

  // The total is required; the photo is optional (spec 039 FR-030).
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByText("Escribe el monto.")).toBeVisible();
  await expect(caja.getByText("Foto del recibo")).toBeVisible();
  await expect(caja.getByText("Opcional", { exact: true })).toBeVisible();

  await caja.getByLabel("Total de la compra, sin el descuento").fill("18000");
  const sums = caja.locator(".provider-total-card .provider-sum-rows");
  await expect(sums.locator("div", { hasText: "El huésped paga" })).toContainText(/₡16\s200/);
  await expect(sums.locator("div", { hasText: "Gana" })).toContainText("18 puntos");
  await caja
    .locator('input[type="file"]')
    .setInputFiles({ name: "recibo.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(caja) });
  await expect(caja.getByText(/^Tomada a las /)).toBeVisible();
  await expect(caja.getByRole("img", { name: "La foto del recibo" })).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider purchase");
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
  const done = caja.locator(".provider-done .provider-sum-rows");
  await expect(done.locator("div", { hasText: "El huésped ganó" })).toContainText("18 puntos");
  await expect(done.locator("div", { hasText: "Foto" })).toContainText("Con foto");
  await expect(caja.getByText(/^Puedes corregirla hasta las /)).toBeVisible();
  // V1 FD 31: the next guest is next, so «Validar otro código» is the main action.
  await expect(caja.getByRole("link", { name: "Validar otro código" })).toHaveClass(/button-primary/);

  // Compras: the purchase and the day's sales, with no commission (founder decision, 2026-12-10).
  await caja.getByRole("link", { name: "Compras", exact: true }).click();
  await expect(caja.getByRole("heading", { name: "Compras", level: 1 })).toBeVisible();
  const row = caja.locator(".provider-purchases-days .provider-list-row").first();
  await expect(row).toContainText(/₡18\s000/);
  await expect(row).toContainText("18 puntos");
  await expect(caja.getByRole("heading", { name: /^Hoy\s*₡18\s000$/ })).toBeVisible();
  await expect(caja.getByRole("main").getByText(/Comisión/)).toHaveCount(0);
  await expectNoViolationsAtBothSizes(caja, "provider purchases");

  // The guest's «Mis puntos» names the business and the amount.
  const guest = await browser.newContext({ locale: "es-CR", viewport: { width: 375, height: 812 } });
  const guestPage = await guest.newPage();
  await guestPage.goto(await stayLink(page, guide, stay.id));
  await expect(guestPage).toHaveURL(/\/es$/);
  await guestPage.goto(`${guestPage.url()}/benefits/points`);
  const entries = guestPage.locator("[data-benefits-entries] li");
  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText(name);
  await expect(entries.first()).toContainText(/₡18\s000/);
  await expect(entries.first()).toContainText("+18 puntos");

  // A correction within 30 minutes, then the cancellation. The sheet is a modal: on a 393 × 852
  // phone it opens in view with focus on its title, and Escape closes it back to «Corregir».
  await caja.setViewportSize({ width: 393, height: 852 });
  const correct = row.getByRole("button", { name: "Corregir" });
  const sheet = caja.getByRole("dialog", { name: "Corregir la compra" });
  await correct.click();
  await expect(sheet).toBeInViewport({ ratio: 1 });
  await expect(sheet.getByRole("heading", { name: "Corregir la compra" })).toBeFocused();
  await caja.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(correct).toBeFocused();
  await correct.click();
  await expect(sheet).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider correction");
  await sheet.getByLabel("Total de la compra, sin el descuento").fill("21000");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(row).toContainText(/₡21\s000/);
  await expect(row).toContainText("21 puntos");

  await row.getByRole("button", { name: "Corregir" }).click();
  await sheet.getByRole("button", { name: "Anular la compra" }).click();
  await expect(sheet.getByText(/^¿Anular esta compra\?/)).toBeVisible();
  await sheet.getByRole("button", { name: "Sí, anular" }).click();
  await expect(row).toContainText("Anulada");
  const pending = caja.locator("section", { hasText: "Falta registrar" });
  await expect(pending.getByRole("link", { name: `Registrar ${code}` })).toBeVisible();
  await guestPage.reload();
  await expect(entries).toHaveCount(3);
  await expect(entries.filter({ hasText: "+3 puntos" })).toContainText("Corrección");
  await expect(entries.filter({ hasText: "−21 puntos" })).toContainText("Corrección");
  await guest.close();

  // The cancelled code can be registered again, but not without the location: «Registrar compra»
  // stays blocked and the amount stays filled in.
  await caja.context().clearPermissions();
  await pending.getByRole("link", { name: "Registrar" }).click();
  await expect(caja.getByRole("heading", { name: "Registrar compra", level: 1 })).toBeVisible();
  await caja.getByLabel("Total de la compra, sin el descuento").fill("9000");
  await caja.getByRole("button", { name: "Permitir", exact: true }).click();
  await expect(caja.getByText("Sin ubicación no se puede registrar")).toBeVisible({
    timeout: 20_000,
  });
  await expect(caja.getByRole("button", { name: "Registrar compra" })).toBeDisabled();
  await expect(caja.getByRole("button", { name: "Reintentar" })).toBeVisible();
  await expect(caja.getByLabel("Total de la compra, sin el descuento")).toHaveValue("9000");
  await caja.context().close();
});
