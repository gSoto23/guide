import { expect, test } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { runSql } from "../helpers/db";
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
 * Spec 029 US6 (T054): Estado de cuenta for the Caja (the running month only) and the Dueño (and
 * «Meses anteriores»), the commission of each purchase rounded half up, and the invoice. All data
 * is fictional.
 */

test("Estado for the Caja and the Dueño, the invoice and past months (T054)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Soda Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const businessId = businessIdOf(name);
  const dueno = uniqueEmail("dueno-estado");
  const caja = uniqueEmail("caja-estado");
  createAccess(businessId, dueno, "owner");
  createAccess(businessId, caja, "cashier");

  await signIn(page, uniqueEmail("anfitrion-estado"));
  const guide = await publishGuide(page, { name: "Casa Xalteva", place: PROVIDER_PLACE });
  const now = liveCodeOf((await addStay(page, guide, 0)).id);
  const before = liveCodeOf((await addStay(page, guide, -1)).id);

  const cajaPhone = await locatedPhone(browser);
  await cajaPhone.goto("/es/provider");
  await signInAsAccess(cajaPhone, caja);
  await expect(cajaPhone).toHaveURL(/\/es\/provider(\/welcome)?$/);
  // 5 % and 3 % of ₡18 750 round up to ₡938 and ₡563.
  await registerPurchase(cajaPhone, now, "18750");
  await registerPurchase(cajaPhone, before, "10000");
  // The second purchase moves to 23:58 on the last day of last month, Managua time.
  runSql(
    `UPDATE purchase SET device_time =
       date_trunc('month', now() AT TIME ZONE 'America/Managua') AT TIME ZONE 'America/Managua'
       - interval '2 minutes'
     WHERE code = $1 AND business_id = $2`,
    [before, businessId],
  );

  // The Caja: the running month, no past months.
  await cajaPhone.locator(".provider-bottom-bar").getByRole("link", { name: "Estado" }).click();
  await expect(cajaPhone.getByRole("heading", { name: "Estado de cuenta", level: 1 })).toBeVisible();
  await expect(cajaPhone.getByText("Comisión del mes, hasta hoy")).toBeVisible();
  await expect(cajaPhone.locator(".metric-value").first()).toHaveText(/₡1\s501/);
  const rows = cajaPhone.locator(".ledger-rows li");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(now);
  await expect(cajaPhone.getByRole("link", { name: "Meses anteriores" })).toHaveCount(0);
  await expect(cajaPhone.getByText(/antes del día 10 del mes siguiente/)).toBeVisible();
  // No Guidesk contact address is configured in e2e: the panel says whom to write to (FR-037).
  await expect(
    cajaPhone.getByText("Escríbele a tu contacto de Guidesk con el código y la fecha."),
  ).toBeVisible();

  // The invoice opens once the worker has cleaned the photo.
  await expect(async () => {
    await cajaPhone.reload();
    await expect(rows.first().getByRole("link", { name: "Factura ›" })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 60_000 });
  await expectNoViolationsAtBothSizes(cajaPhone, "provider statement");
  const href = await rows.first().getByRole("link", { name: "Factura ›" }).getAttribute("href");
  const invoice = await cajaPhone.request.get(href!);
  expect(invoice.status()).toBe(200);
  expect(invoice.headers()["content-type"]).toContain("image/webp");

  await cajaPhone.goto("/es/provider/statement/history");
  await expect(cajaPhone).toHaveURL(/\/es\/provider\/statement$/);
  await cajaPhone.context().close();

  // The Dueño: «Meses anteriores» and last month's purchase.
  const duenoPhone = await locatedPhone(browser);
  await duenoPhone.goto("/es/provider/statement");
  await signInAsAccess(duenoPhone, dueno);
  await expect(duenoPhone).toHaveURL(/\/es\/provider\/(statement|welcome)$/);
  await duenoPhone.goto("/es/provider/statement");
  await duenoPhone.getByRole("link", { name: "Meses anteriores" }).click();
  await expect(duenoPhone.getByRole("heading", { name: "Meses anteriores", level: 1 })).toBeVisible();
  const month = duenoPhone.locator(".provider-rows li").first();
  await expect(month).toContainText(/1 compra · Comisión ₡800/);
  await expectNoViolationsAtBothSizes(duenoPhone, "provider statement history");
  await month.getByRole("link").click();
  await expect(duenoPhone.getByText("Comisión", { exact: true }).first()).toBeVisible();
  await expect(duenoPhone.locator(".ledger-rows li")).toHaveCount(1);
  await expect(duenoPhone.locator(".ledger-rows li").first()).toContainText(before);
  await expect(duenoPhone.getByText("Se cobra al cerrar el mes.")).toHaveCount(0);
  await duenoPhone.context().close();
});
