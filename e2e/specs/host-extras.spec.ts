import { expect, test } from "@playwright/test";
import { addExtra } from "../helpers/extras";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 032a US5 (T033): the old requests address lands on Extras › Pedidos with «Este mes», where
 * requests arrive and the no-commission note; «Lo que ofreces» picks a house and edits its extras.
 * Approving and rejecting are covered by extras-us3 and requests-whatsapp, and the layout by
 * extras-layout. Fictional data.
 */
test("Extras: Pedidos, the month and the catalog by property", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("host-extras"));
  const colibri = await publishGuide(page);
  const tucan = await publishGuide(page, { name: "Casa Tucán" });
  await addExtra(page, tucan, { name: { es: "Desayuno típico" }, price: 12 });

  await page.goto("/es/requests");
  await expect(page).toHaveURL(/\/es\/extras$/);
  await expect(page.getByRole("heading", { name: "Extras", level: 1 })).toBeVisible();
  await expect(page.getByText("No hay pedidos por aprobar.")).toBeVisible();
  await expect(page.getByText(/^No tienes WhatsApp ni correo activos/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Este mes" })).toContainText("Nada aprobado todavía");
  await expect(page.getByText("Guidesk no cobra comisión por los extras.")).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "Extras › Pedidos");

  const tabs = page.getByRole("navigation", { name: "Secciones de Extras" });
  await tabs.getByRole("link", { name: "Lo que ofreces" }).click();
  await expect(page).toHaveURL(/\/es\/extras\/catalog$/);
  await expect(tabs.getByRole("link", { name: "Lo que ofreces" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const house = page.getByLabel("Propiedad");
  await house.selectOption({ label: "Casa Tucán" });
  await expect(page.getByRole("heading", { name: "Desayuno típico" })).toBeVisible();
  await house.selectOption({ label: "Casa Colibrí" });
  await expect(page.getByText("Desayuno típico")).toHaveCount(0);
  const add = page.getByRole("button", { name: "Agregar un extra" });
  await expect(add).toBeVisible();
  // From 1024 px «Agregar un extra» is on the house select's line, and choosing a house keeps the
  // keyboard on the select.
  await page.setViewportSize({ width: 1280, height: 900 });
  await house.focus();
  await house.selectOption({ label: "Casa Tucán" });
  await expect(page.getByRole("heading", { name: "Desayuno típico" })).toBeVisible();
  await expect(house).toBeFocused();
  const [select, button] = [await house.boundingBox(), await add.boundingBox()];
  expect(Math.abs(select!.y + select!.height / 2 - (button!.y + button!.height / 2))).toBeLessThan(2);
  expect(button!.x).toBeGreaterThan(select!.x + select!.width);
  await page.setViewportSize({ width: 412, height: 839 });
  await expectNoViolationsAtBothSizes(page, "Extras › Lo que ofreces");

  // A house's own Extras tab still opens its catalog (spec 032a US3).
  await page.goto(`/es/extras/catalog?propertyId=${colibri.propertyId}`);
  await expect(house).toHaveValue(colibri.propertyId);
});
