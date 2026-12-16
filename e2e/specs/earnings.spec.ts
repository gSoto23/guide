import { expect, test } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { querySql } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import {
  businessIdOf,
  createAccess,
  liveCodeOf,
  locatedPhone,
  PROVIDER_PLACE,
  registerPurchase,
  signInAsAccess,
} from "../helpers/provider";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 031 US3 and US4 (T026, T031): «Ganancias». A guest's purchase shows the host's share as
 * «Comercio aún no paga»; the host adds payout details (a wrong SINPE Móvil number is explained
 * next to the field), sees only the masked hint afterwards, and the database keeps no number in
 * clear text. Axe at 375 and 1280 px. All data is fictional.
 */
test("Ganancias: the share of a guest's purchase and the payout details (T026, T031)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const name = `Soda Ganancias ${Date.now() % 1_000_000}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const caja = uniqueEmail("caja-ganancias");
  createAccess(businessIdOf(name), caja, "cashier");

  await signIn(page, uniqueEmail("anfitrion-ganancias"));
  const guide = await publishGuide(page, { name: "Casa Jinotepe", place: PROVIDER_PLACE });
  const code = liveCodeOf((await addStay(page, guide, 0)).id);

  const cajaPhone = await locatedPhone(browser);
  await cajaPhone.goto("/es/provider");
  await signInAsAccess(cajaPhone, caja);
  await expect(cajaPhone).toHaveURL(/\/es\/provider(\/welcome)?$/);
  await registerPurchase(cajaPhone, code, "18750");
  await cajaPhone.context().close();

  // The row: the house, the business, the purchase and the host's 3 % (₡563), still waiting.
  await page.goto("/es/earnings");
  await expect(page.getByRole("heading", { name: "Ganancias", level: 1 })).toBeVisible();
  // A table row on a desktop, a stacked row on a phone: the one shown.
  const row = page.locator("tr, li.ledger-row").filter({ hasText: name }).filter({ visible: true });
  await expect(row).toContainText("Casa Jinotepe");
  await expect(row).toContainText("563");
  await expect(row).toContainText("Comercio aún no paga");
  await expect(page.getByText("Aún no nos dices cómo pagarte.")).toBeVisible();
  await expectNoViolationsAtBothSizes(page, "Ganancias");

  // The dialog: a wrong number is explained next to the field; nothing is saved.
  await page.getByRole("button", { name: "Agregar datos de pago" }).click();
  const dialog = page.getByRole("dialog", { name: "Datos de pago" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Número de SINPE Móvil").fill("2222 3333");
  await dialog.getByLabel("Nombre del titular").fill("Ana Prueba Mora");
  await dialog.getByLabel("Cédula o identificación del titular").fill("1-0234-0567");
  await dialog.getByRole("button", { name: "Guardar datos de pago" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/8 dígitos que empiezan con 5, 6, 7 u 8/);
  await expect(dialog.getByLabel("Número de SINPE Móvil")).toHaveAttribute("aria-invalid", "true");
  await expectNoViolationsAtBothSizes(page, "the payout details dialog");

  await dialog.getByLabel("Número de SINPE Móvil").fill("8888 5634");
  await dialog.getByRole("button", { name: "Guardar datos de pago" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Datos de pago guardados.")).toBeVisible();
  await expect(page.getByText("SINPE Móvil ···· 5634")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cambiar", exact: true })).toBeFocused();

  // The database keeps the envelope and the hint, never the number in clear text (SEC-26).
  const [saved] = querySql<{ stored: string }>(
    `SELECT d.hint || ' ' || encode(d.details_ciphertext, 'escape') AS stored FROM payout_details d
     JOIN property p ON p.workspace_id = d.workspace_id WHERE p.id = $1`,
    [guide.propertyId],
  );
  const stored = saved?.stored ?? "";
  expect(stored).toContain("SINPE Móvil ···· 5634");
  expect(stored).not.toContain("88885634");
  expect(stored).not.toContain("Ana Prueba Mora");

  // Deleting the workspace forfeits the unpaid share, and the danger zone says so (E2, FR-041).
  await page.goto("/es/settings/workspace");
  await page.getByRole("button", { name: /^Eliminar el espacio de trabajo/ }).click();
  await expect(
    page.getByText(
      "Tus ganancias tienen ₡563 sin pagar. Si eliminas el espacio de trabajo, no se pagarán.",
    ),
  ).toBeVisible();
});
