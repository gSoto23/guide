import { expect, test } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 008 US1 (quickstart 1, T016): the owner adds the suggested airport pickup, a pre-approved
 * bike rental, and a late checkout with the turnover rule, then copies the pickup to another
 * property. Spec 039: each extra opens on its own page and comes back to the house's tab. Fictional
 * data.
 */
test("quickstart 1: the extras catalog", async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("extras-us1"));
  await publishGuide(page, { name: "Casa Tucán" });
  const guide = await publishGuide(page);

  await page.goto(`/es/properties/${guide.propertyId}`);
  // Spec 032a: the house's «Extras» tab.
  await page
    .getByRole("navigation", { name: "Secciones de la propiedad" })
    .getByRole("link", { name: "Extras" })
    .click();
  await expect(page.getByRole("heading", { name: "Extras", level: 1 })).toBeVisible();
  await expect(page.getByText("Todavía no hay extras.")).toBeVisible();

  // The suggestion opens a filled-in page; the host sets the price and saves.
  await page.getByRole("link", { name: "Recogida en el aeropuerto" }).click();
  await expect(page.getByRole("heading", { name: "Nuevo extra", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Recogida en el aeropuerto");
  await expect(page.getByLabel("Fecha y hora")).toBeChecked();
  await page.getByLabel("Precio", { exact: true }).fill("85");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(new RegExp(`/es/properties/${guide.propertyId}/extras$`));
  await expect(page.getByText(/^Guardado\./)).toBeVisible();
  const cards = page.locator(".extra-card");
  const pickup = cards.filter({ hasText: "Recogida en el aeropuerto" });
  await expect(pickup).toContainText("85");
  await expect(pickup.locator(".extra-rules")).toHaveText(/Elige fecha y hora\s*24 h antes$/);

  // A wrong price is explained next to the field and nothing is saved.
  await page.getByRole("link", { name: "Nuevo extra" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Alquiler de bicicleta");
  await page.getByLabel("Precio", { exact: true }).fill("12.345");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Escribe un precio de 0 a 100.000 con hasta dos decimales.")).toBeVisible();
  await page.getByLabel("Precio", { exact: true }).fill("15");
  await page.getByLabel("Solo la fecha").check();
  await page.getByLabel("Aprobar sin preguntarme").check();
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText(/^Guardado\./)).toBeVisible();
  await expect(cards.filter({ hasText: "Alquiler de bicicleta" })).toContainText("se aprueba sola");

  await page.getByRole("link", { name: "Nuevo extra" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Salida tardía");
  await page.getByLabel("Precio", { exact: true }).fill("20");
  await page.getByLabel("Entrada temprana o salida tardía").check();
  await page.getByLabel("Salida tardía (el día de salida)").check();
  // Early check-in and late checkout happen once per stay.
  await expect(page.getByLabel("Máximo por estadía")).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText(/^Guardado\./)).toBeVisible();
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(2)).toContainText("Salida tardía");
  await expect(cards.nth(2).locator(".extra-rules")).toContainText("El día de salida");

  // Spec 035: the «…» menu holds the order, copy and delete; spec 039: the switch shows or hides it.
  const late = cards.filter({ hasText: "Salida tardía" });
  await late.getByRole("button", { name: "Más acciones de “Salida tardía”" }).click();
  await late.getByRole("menuitem", { name: "Subir “Salida tardía”" }).click();
  await expect(cards.nth(1)).toContainText("Salida tardía");
  const shown = late.getByRole("switch", { name: "Visible “Salida tardía”" });
  await expect(shown).toBeChecked();
  await shown.click();
  await expect(shown).not.toBeChecked();
  await expect(late).toHaveClass(/is-hidden/);

  // On a phone the row itself opens the extra's page, which goes back to the house's tab.
  await expect(page.getByRole("link", { name: /^Editar/ })).toHaveCount(0);
  await pickup.click({ position: { x: 24, y: 24 } });
  await expect(page.getByRole("heading", { name: "Recogida en el aeropuerto", level: 1 })).toBeVisible();
  await page.locator(".back-link").click();
  await expect(page).toHaveURL(new RegExp(`/es/properties/${guide.propertyId}/extras$`));
  // From 1024 px it is a link on the card, and «Cancelar» goes back.
  await page.setViewportSize({ width: 1280, height: 900 });
  await pickup.getByRole("link", { name: "Editar “Recogida en el aeropuerto”" }).click();
  await expect(page.getByRole("heading", { name: "Recogida en el aeropuerto", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(new RegExp(`/es/properties/${guide.propertyId}/extras$`));
  await page.setViewportSize({ width: 412, height: 839 });

  // Copy the pickup to the other property.
  await pickup.getByRole("button", { name: /^Más acciones de/ }).click();
  await pickup.getByRole("menuitem", { name: "Copiar a otras propiedades" }).click();
  await pickup.getByLabel("Casa Tucán").check();
  await pickup.getByRole("button", { name: "Copiar", exact: true }).click();
  await expect(page.getByText("Copiado a 1 propiedad.")).toBeVisible();
});
