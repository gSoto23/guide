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
 * Spec 029 US6 (T054) and spec 031 US1 (T016): Estado de cuenta is the Dueño's only (founder
 * decision, 2026-12-10): the month's total to pay (each commission rounded half up), the purchases
 * with no commission, the invoice, and «Meses anteriores» with each issued statement's state and
 * simulated invoice reference. A Caja has no Estado tab and is sent back to Validar. All data is
 * fictional.
 */

test("Estado for the Dueño only, the total to pay, the invoice and past months (T054)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Soda Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, {
    name,
    category: "food",
    discount: 10,
    conditionEs: "En el local",
  });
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
  // The month close issues last month's statement (the worker's job, research D3); if the worker's
  // own tick got there first, its statement stays.
  const lastMonth = `to_char(date_trunc('month', now() AT TIME ZONE 'America/Managua')
    - interval '1 day', 'YYYY-MM')`;
  runSql(
    `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc, commission_crc,
       credits_crc, total_crc, invoice_reference, status, due_on, issued_at)
     VALUES ($1, ${lastMonth}, 1, 10000, 800, 0, 800,
       'SIM-' || to_char(now(), 'YYYYMM') || '-' || lpad((random() * 999999)::int::text, 6, '0'),
       'sent', (date_trunc('month', now() AT TIME ZONE 'America/Managua') + interval '9 days')::date,
       now())
     ON CONFLICT (business_id, month) DO NOTHING`,
    [businessId],
  );
  runSql(
    `INSERT INTO business_statement_line (statement_id, kind, amount_crc, purchase_id)
     SELECT s.id, 'purchase', 800, p.id
     FROM business_statement s, purchase p
     WHERE s.business_id = $1 AND s.month = ${lastMonth} AND p.business_id = $1 AND p.code = $2
       AND NOT EXISTS (SELECT 1 FROM business_statement_line l WHERE l.purchase_id = p.id)`,
    [businessId, before],
  );

  // The Caja: no Estado tab, and the addresses lead back to Validar.
  await expect(cajaPhone.locator(".provider-bottom-bar").getByRole("link")).toHaveCount(2);
  await expect(
    cajaPhone.locator(".provider-bottom-bar").getByRole("link", { name: "Estado" }),
  ).toHaveCount(0);
  for (const path of ["/es/provider/statement", "/es/provider/statement/history"]) {
    await cajaPhone.goto(path);
    await expect(cajaPhone).toHaveURL(/\/es\/provider(\/welcome)?$/);
    await expect(cajaPhone.getByRole("heading", { name: "Estado de cuenta" })).toHaveCount(0);
  }
  await cajaPhone.context().close();

  // The Dueño: the month's total to pay, with no commission on any line.
  const duenoPhone = await locatedPhone(browser);
  await duenoPhone.goto("/es/provider/statement");
  await signInAsAccess(duenoPhone, dueno);
  await expect(duenoPhone).toHaveURL(/\/es\/provider\/(statement|welcome)$/);
  await duenoPhone.goto("/es/provider/statement");
  await expect(
    duenoPhone.getByRole("heading", { name: "Estado de cuenta", level: 1 }),
  ).toBeVisible();
  await expect(duenoPhone.getByText("Total a pagar del mes, hasta hoy")).toBeVisible();
  // ₡938 + ₡563.
  await expect(duenoPhone.locator(".stat-tile-value").first()).toHaveText(/₡1\s501/);
  await expect(duenoPhone.getByRole("main").getByText(/Comisión/)).toHaveCount(0);
  const rows = duenoPhone.locator(".ledger-rows li");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(now);
  await expect(duenoPhone.getByText(/antes del día 10 del mes siguiente/)).toBeVisible();
  // No Guidesk contact address is configured in e2e: the panel says whom to write to (FR-037).
  await expect(
    duenoPhone.getByText("Escríbele a tu contacto de Guidesk con el código y la fecha."),
  ).toBeVisible();

  // The invoice opens once the worker has cleaned the photo.
  await expect(async () => {
    await duenoPhone.reload();
    await expect(rows.first().getByRole("link", { name: "Factura ›" })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 60_000 });
  await expectNoViolationsAtBothSizes(duenoPhone, "provider statement");
  const href = await rows.first().getByRole("link", { name: "Factura ›" }).getAttribute("href");
  const invoice = await duenoPhone.request.get(href!);
  expect(invoice.status()).toBe(200);
  expect(invoice.headers()["content-type"]).toContain("image/webp");

  // «Meses anteriores» and last month's purchase.
  await duenoPhone.getByRole("link", { name: "Meses anteriores" }).click();
  await expect(
    duenoPhone.getByRole("heading", { name: "Meses anteriores", level: 1 }),
  ).toBeVisible();
  const month = duenoPhone.locator(".provider-rows li").first();
  await expect(month).toContainText(/1 compra · ₡800/);
  await expect(month).toContainText(/Por pagar · vence el 10/);
  await expectNoViolationsAtBothSizes(duenoPhone, "provider statement history");
  await month.getByRole("link").click();
  await expect(duenoPhone.getByText("Total a pagar del mes", { exact: true })).toBeVisible();
  await expect(duenoPhone.locator(".ledger-rows li")).toHaveCount(1);
  await expect(duenoPhone.locator(".ledger-rows li").first()).toContainText(before);
  await expect(duenoPhone.getByText("Se cobra al cerrar el mes.")).toHaveCount(0);
  await expect(duenoPhone.getByText(/^Factura simulada SIM-\d{6}-\d{6}\./)).toBeVisible();
  await duenoPhone.context().close();
});
