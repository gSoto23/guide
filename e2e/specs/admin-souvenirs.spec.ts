import { expect, test } from "@playwright/test";
import { drawnPhoto } from "../helpers/photo";
import { createBusiness, expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 027 US5 (T044, quickstart 6): add a souvenir with its photo (the real upload pipeline),
 * pause and edit it; a table at 1280 px and stacked rows at 375 px. Fictional shop and souvenir
 * only.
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
  await expect(page.getByRole("heading", { name: "Catálogo de souvenirs" })).toBeVisible();

  await page.getByRole("button", { name: "Nuevo souvenir" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("combobox", { name: "Tienda" }).selectOption({ label: shop });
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

  const row = page.locator(".ledger-table tr").filter({ hasText: souvenir });
  await expect(row).toContainText(shop);
  await expect(row).toContainText("120 puntos");
  await expect(row).toContainText("₡2 500");
  await expect(row).toContainText("Activo");
  await expect(row.locator("img.souvenir-thumb")).toBeVisible();
  await expectNoViolations(page, "souvenir table at 1280 px");

  await row.getByRole("button", { name: `Editar ${souvenir}` }).click();
  await form.getByLabel("Puntos").fill("150");
  await form.getByRole("radio", { name: "Pausado" }).check();
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(`Cambios en ${souvenir} guardados.`)).toBeVisible();
  await expect(row).toContainText("150 puntos");
  await expect(row).toContainText("Pausado");

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator(".ledger-table")).toBeHidden();
  const stacked = page.locator(".ledger-rows li").filter({ hasText: souvenir });
  await expect(stacked).toContainText("150 puntos");
  await expect(stacked).toContainText("Pausado");
  await expectNoViolations(page, "souvenir rows at 375 px");
});
