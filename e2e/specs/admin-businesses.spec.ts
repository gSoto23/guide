import { expect, test, type Page } from "@playwright/test";
import { fillCostaRicaAddress } from "../helpers/address";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 027 US2 (T027, quickstart 3): a business with every field, the pin from «Pegar enlace» (the
 * no-key path), the status chips, master-detail at 1280 px and the detail page at 375 px, then
 * «Mandar aviso», «Sacar de la red» (with the passkey when the last one is older than 10 minutes)
 * and «Volver a activar». Fictional business only.
 */
async function changeStatus(page: Page, action: string, reason: string | null) {
  await page.locator(".business-detail").getByRole("button", { name: action }).click();
  const dialog = page.getByRole("dialog");
  if (reason) await dialog.getByLabel("Motivo").fill(reason);
  await dialog.getByRole("button", { name: action }).click();
  // A passkey older than 10 minutes is asked again; a fresh sign-in skips it.
  const passkey = page.getByRole("button", { name: "Usar mi passkey" });
  if (await passkey.waitFor({ timeout: 2_000 }).then(() => true, () => false)) {
    await passkey.click();
  }
}

test("staff create a business and move it through the network statuses", async ({ page }) => {
  test.setTimeout(180_000);
  const name = `Soda La Ceiba ${Date.now().toString(36)}`;
  await signInAsStaff(page, "admin-businesses");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page);

  await page.getByRole("link", { name: "Nuevo comercio" }).click();
  await expect(page).toHaveURL(/\/es\/admin\/businesses\/new$/);
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByRole("combobox", { name: "Categoría" }).selectOption("food");
  await page.getByRole("combobox", { name: "Zona" }).selectOption({ label: "La Fortuna" });
  await fillCostaRicaAddress(page, "100 m sur del parque central", "La Fortuna");
  await page.getByLabel("Enlace de Google Maps o Waze, o coordenadas").fill("10.4678, -84.6427");
  await page.getByRole("button", { name: "Pegar enlace" }).click();
  await expect(page.getByText("Pin en 10.467800, -84.642700")).toBeVisible();
  await page.getByRole("button", { name: "Agregar horario" }).first().click();
  await page.getByLabel("Lunes, horario 1: abre").fill("08:00");
  await page.getByLabel("Lunes, horario 1: cierra").fill("17:00");
  await page.getByLabel("Instagram", { exact: true }).fill("https://instagram.com/sodalaceiba");
  await page.getByLabel("Recibe reservas por WhatsApp").check();
  await page.getByLabel("Número de WhatsApp").fill("+506 8888 7777");
  await page.getByLabel("Pide la hora").check();
  await page.getByLabel("Pide cuántas personas").check();
  await expectNoViolations(page, "new business form");
  await page.getByRole("button", { name: "Crear comercio" }).click();

  await expect(page).toHaveURL(/\/es\/admin\/businesses\/[0-9a-f-]{36}$/);
  const detail = page.locator(".business-detail");
  await expect(detail.getByRole("heading", { name })).toBeVisible();
  await expect(detail.locator(".business-detail-header")).toContainText("Activo");
  await expect(detail).toContainText("Faltan datos");
  // Master-detail from 1024 px: the list stays beside the business.
  await expect(page.getByRole("heading", { name: "Comercios y ofertas" })).toBeVisible();
  const list = page.locator(".business-list");
  await expect(list.getByText(name)).toBeVisible();
  await expectNoViolations(page, "business detail at 1280 px");

  await page.getByRole("button", { name: /^Fuera \d+$/ }).click();
  await expect(list.getByText(name)).toHaveCount(0);
  await page.getByRole("button", { name: /^Activos \d+$/ }).click();
  await expect(list.getByText(name)).toBeVisible();

  await changeStatus(page, "Mandar aviso", "Cambió el horario sin avisar");
  await expect(detail.locator(".business-detail-header")).toContainText("Avisado");
  await changeStatus(page, "Sacar de la red", "Cerró el local");
  await expect(detail.locator(".business-detail-header")).toContainText("Fuera de la red");
  await page.getByRole("button", { name: /^Fuera \d+$/ }).click();
  await expect(list.getByText(name)).toBeVisible();
  await changeStatus(page, "Volver a activar", null);
  await expect(detail.locator(".business-detail-header")).toContainText("Activo");

  // On a phone the detail is its own page, with a way back to the list.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(detail.getByRole("heading", { name })).toBeVisible();
  // Under 1024 px the page header stays and the list body steps aside.
  await expect(page.locator(".business-list-body")).toBeHidden();
  await expect(detail.getByRole("link", { name: "‹ Todos los comercios" })).toBeVisible();
  await expectNoViolations(page, "business detail at 375 px");
});
