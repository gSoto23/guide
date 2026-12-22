import { expect, test } from "@playwright/test";
import { drawnPhoto } from "../helpers/photo";
import { createBusiness, expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 027 US5 (T044, quickstart 6; spec 039 drawing 04): add a souvenir to a shop from «Agregar a
 * esta tienda» with its photo (the real upload pipeline), then pause and edit it from its card;
 * the cards by shop at 1280 px and at 375 px, and the chips and the shop filter. Fictional shop
 * and souvenir only.
 */
test("staff add, pause and edit a souvenir", async ({ page }) => {
  test.setTimeout(360_000);
  const tag = Date.now().toString(36);
  const shop = `Tienda Volcán ${tag}`;
  const souvenir = `Taza del volcán ${tag}`;
  await signInAsStaff(page, "admin-souvenirs");
  await createBusiness(page, shop, "souvenirs");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/souvenirs");
  await expect(page.getByRole("heading", { level: 1, name: "Souvenirs" })).toBeVisible();
  await page.getByRole("combobox", { name: "Tienda" }).selectOption({ label: shop });
  const group = page.locator(".souvenir-shop-group").filter({ hasText: shop });
  await expect(group.getByRole("heading", { level: 2 })).toHaveText(`${shop} 0 souvenirs`);

  await group.getByRole("button", { name: `Agregar a esta tienda ${shop}` }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByRole("combobox", { name: "Tienda" }).locator("option:checked")).toHaveText(
    shop,
  );
  await form.getByLabel("Nombre").fill(souvenir);
  await form.getByLabel("Puntos").fill("120");
  await form.getByLabel("Costo acordado (colones)").fill("2 500");
  await form
    .locator("input[type=file]")
    .setInputFiles({ name: "taza.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(page) });
  await expect(form.locator("img.souvenir-thumb-large")).toBeVisible({ timeout: 240_000 });
  await expect(form.getByText("Cambiar foto")).toBeVisible();
  await expectNoViolations(page, "new souvenir form");
  await form.getByRole("button", { name: "Crear souvenir" }).click();
  await expect(page.getByText(`${souvenir} agregado al catálogo.`)).toBeVisible();

  const card = group.locator(".souvenir-card").filter({ hasText: souvenir });
  await expect(group.getByRole("heading", { level: 2 })).toHaveText(`${shop} 1 souvenir`);
  await expect(card).toContainText("120 puntos");
  await expect(card).toContainText("Guidesk paga ₡2 500");
  await expect(card).toContainText("Activo");
  await expect(card.locator("img.souvenir-card-photo")).toBeVisible();
  await expectNoViolations(page, "souvenir cards at 1280 px");

  await card.getByRole("button", { name: `Editar ${souvenir}` }).click();
  await form.getByLabel("Puntos").fill("150");
  await form.getByRole("radio", { name: "Pausado" }).check();
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(`Cambios en ${souvenir} guardados.`)).toBeVisible();
  await expect(card).toContainText("150 puntos");
  await expect(card).toContainText("Pausado");
  await page.getByRole("button", { name: /^Activos \d+$/ }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: /^Pausados \d+$/ }).click();
  await expect(card).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(card).toContainText("150 puntos");
  await expect(card).toContainText("Pausado");
  await expectNoViolations(page, "souvenir cards at 375 px");
});
