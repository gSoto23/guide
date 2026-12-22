import { expect, test } from "@playwright/test";
import { addExtra } from "../helpers/extras";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 032a US5 (T033), spec 039: the old requests address lands on Extras › Pedidos with the
 * month's card, where requests arrive and the no-commission note; «Lo que ofreces» shows each
 * house's extras, or one house's. Approving and rejecting are covered by extras-us3 and
 * requests-whatsapp, and the layout by extras-layout. Fictional data.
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
  await expect(page.locator(".requests-month")).toContainText("Nada aprobado todavía");
  await expect(page.getByText("Guidesk no cobra comisión por los extras.")).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "Extras › Pedidos");

  const tabs = page.getByRole("navigation", { name: "Secciones de Extras" });
  await tabs.getByRole("link", { name: "Lo que ofreces" }).click();
  await expect(page).toHaveURL(/\/es\/extras\/catalog$/);
  await expect(tabs.getByRole("link", { name: "Lo que ofreces" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // Every house under its name, the one without extras with the suggestions.
  await expect(page.getByRole("heading", { name: /^Casa Colibrí/, level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Casa Tucán/, level: 2 })).toBeVisible();
  await expect(page.getByText("Todavía no hay extras.")).toBeVisible();
  const house = page.getByLabel("Propiedad");
  await house.selectOption({ label: "Casa Tucán" });
  await expect(page).toHaveURL(new RegExp(`propertyId=${tucan.propertyId}`));
  await expect(page.getByRole("heading", { name: "Desayuno típico" })).toBeVisible();
  await house.selectOption({ label: "Casa Colibrí" });
  await expect(page.getByText("Desayuno típico")).toHaveCount(0);
  const add = page.getByRole("link", { name: "Nuevo extra" });
  await expect(add).toBeVisible();
  // From 1024 px «Nuevo extra» is on the title's line and the house select at the end of the tabs'
  // line; choosing a house keeps the keyboard on the select.
  await page.setViewportSize({ width: 1280, height: 900 });
  await house.focus();
  await house.selectOption({ label: "Casa Tucán" });
  await expect(page.getByRole("heading", { name: "Desayuno típico" })).toBeVisible();
  await expect(house).toBeFocused();
  const middle = (box: { y: number; height: number } | null) => box!.y + box!.height / 2;
  const [title, button] = [
    await page.getByRole("heading", { name: "Extras", level: 1 }).boundingBox(),
    await add.boundingBox(),
  ];
  expect(Math.abs(middle(title) - middle(button))).toBeLessThan(4);
  const [select, nav] = [await house.boundingBox(), await tabs.boundingBox()];
  expect(Math.abs(middle(select) - middle(nav))).toBeLessThan(4);
  expect(select!.x).toBeGreaterThan(nav!.x + nav!.width);
  await page.setViewportSize({ width: 412, height: 839 });
  await expectNoViolationsAtBothSizes(page, "Extras › Lo que ofreces");

  // A house's own Extras tab still opens its catalog (spec 032a US3).
  await page.goto(`/es/extras/catalog?propertyId=${colibri.propertyId}`);
  await expect(house).toHaveValue(colibri.propertyId);
});
