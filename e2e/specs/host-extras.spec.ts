import { expect, test } from "@playwright/test";
import { addExtra } from "../helpers/extras";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 032a US5 (T033): the old requests address lands on Extras › Pedidos with its side cards and
 * the no-commission note; «Catálogo por propiedad» picks a house and edits its extras. Approving
 * and rejecting are covered by extras-us3 and requests-whatsapp. Fictional data.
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
  await expect(page.getByRole("heading", { name: "Por aprobar (0)" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Cómo te llegan los pedidos" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Este mes" })).toContainText("Nada aprobado todavía");
  await expect(page.getByText(/Guidesk no cobra ni se queda con una comisión/)).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "Extras › Pedidos");

  const tabs = page.getByRole("navigation", { name: "Secciones de Extras" });
  await tabs.getByRole("link", { name: "Catálogo por propiedad" }).click();
  await expect(page).toHaveURL(/\/es\/extras\/catalog$/);
  await expect(tabs.getByRole("link", { name: "Catálogo por propiedad" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const house = page.getByLabel("Propiedad");
  await house.selectOption({ label: "Casa Tucán" });
  await expect(page.getByRole("heading", { name: "Desayuno típico" })).toBeVisible();
  await house.selectOption({ label: "Casa Colibrí" });
  await expect(page.getByText("Desayuno típico")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Agregar un extra" })).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "Extras › Catálogo");

  // A house's own Extras tab still opens its catalog (spec 032a US3).
  await page.goto(`/es/extras/catalog?propertyId=${colibri.propertyId}`);
  await expect(house).toHaveValue(colibri.propertyId);
});
