import { readFile } from "node:fs/promises";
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
import { expectNoViolations, expectReachable, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 031 US5 (T034; spec 039 drawing 07): «Pagos». A guest's purchase of 120 days ago, on a
 * statement the business paid, makes its host ready with ₡9,400 and SINPE Móvil details; staff
 * download the bank list (it holds the full details and the reference), see the pending batch, and
 * mark it paid. Axe at 1280 and 375 px. All data is fictional.
 */
const AGO = "interval '120 days'";

test("staff export the bank list and mark the batch paid in «Pagos» (T034)", async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Pagos ${tag}`;
  const workspaceName = `Anfitriona Pagos ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name: soda, category: "food", discount: 10, conditionEs: "En el local" });
  const businessId = businessIdOf(soda);
  const caja = uniqueEmail("caja-pagos");
  createAccess(businessId, caja, "cashier");

  // The host: a guide, a stay and payout details saved through the API.
  const host = await browser.newPage();
  await signIn(host, uniqueEmail("anfitriona-pagos"));
  const guide = await publishGuide(host, { name: "Casa Masaya", place: PROVIDER_PLACE });
  const code = liveCodeOf((await addStay(host, guide, 0)).id);
  runSql(`UPDATE workspace SET name = $2 WHERE id = $1`, [guide.workspaceId, workspaceName]);
  const saved = await host.request.put(`/api/v1/workspaces/${guide.workspaceId}/payout-details`, {
    data: {
      method: "sinpe_movil",
      number: "8888 5634",
      holderName: "Ana Prueba Mora",
      holderId: "1-0234-0567",
    },
  });
  expect(saved.status()).toBe(200);
  await host.context().close();

  // The purchase: 3 % of ₡313,334 is ₡9,400. It moves 120 days back, onto a paid statement.
  const cajaPhone = await locatedPhone(browser);
  await cajaPhone.goto("/es/provider");
  await signInAsAccess(cajaPhone, caja);
  await expect(cajaPhone).toHaveURL(/\/es\/provider(\/welcome)?$/);
  await registerPurchase(cajaPhone, code, "313334");
  await cajaPhone.context().close();
  runSql(
    `WITH p AS (
       UPDATE purchase SET device_time = now() - ${AGO}, received_at = now() - ${AGO}
       WHERE code = $1 AND business_id = $2 RETURNING id)
     UPDATE host_earning SET earned_at = now() - ${AGO} WHERE purchase_id IN (SELECT id FROM p)`,
    [code, businessId],
  );
  const month = `to_char((now() - ${AGO}) AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM')`;
  runSql(
    `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc, commission_crc,
       credits_crc, total_crc, invoice_reference, status, due_on, issued_at, paid_on, paid_method)
     VALUES ($1, ${month}, 1, 313334, 15667, 0, 15667,
       'SIM-' || replace(${month}, '-', '') || '-' || lpad((random() * 999999)::int::text, 6, '0'),
       'paid', (now() - interval '80 days')::date, now() - interval '85 days',
       (now() - interval '82 days')::date, 'transfer')`,
    [businessId],
  );
  runSql(
    `INSERT INTO business_statement_line (statement_id, kind, amount_crc, purchase_id)
     SELECT s.id, 'purchase', 15667, p.id FROM business_statement s, purchase p
     WHERE s.business_id = $1 AND s.month = ${month} AND p.code = $2 AND p.business_id = $1`,
    [businessId, code],
  );

  // A6: the host is ready with the masked details only.
  await signInAsStaff(page, "admin-pagos");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/payouts");
  await expect(page.getByRole("heading", { name: "Pagos", level: 1 })).toBeVisible();
  await expect(
    page.getByText(/^Lo que Guidesk les paga a los anfitriones el \d+ de \p{L}+$/u),
  ).toBeVisible();
  // Spec 039 drawing 07: the three steps, the first one to do now.
  const steps = page.getByRole("list", { name: "Pasos del pago" });
  await expect(steps.locator('[aria-current="step"]')).toHaveText(
    /Descargar la lista para el banco/,
  );
  const row = page.locator(".ledger-table tbody tr").filter({ hasText: workspaceName });
  await expect(row).toContainText("SINPE Móvil ···· 5634");
  await expect(row).toContainText(/₡9\s400/);
  await expect(row).toContainText("Listo");
  await expect(page.getByText("88885634")).toHaveCount(0);
  await expectNoViolations(page, "payouts at 1280 px");

  // The export freezes the batch and downloads the list; the passkey sign-in is recent.
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar lista del banco" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^guidesk-pagos-\d{4}-\d{2}-\d{2}\.csv$/);
  // A copy, not `download.path()`: the Linux browser of `scripts/e2e-linux.sh` is remote.
  const list = testInfo.outputPath("lista.csv");
  await download.saveAs(list);
  const csv = await readFile(list, "utf8");
  expect(csv).toMatch(/Ana Prueba Mora,102340567,sinpe_movil,88885634,9400,GUIDESK-\d{4}-\d{2}-\d{2}-[0-9A-F]{8}/);
  await expect(page.getByText("Lista descargada.")).toBeVisible();
  const batch = page.locator("section.card").filter({ hasText: /^Lote del/ });
  await expect(batch.getByRole("heading", { name: /^Lote del / })).toBeVisible();
  await expect(batch).toContainText(/descargado 1 vez/);
  await expect(steps.locator('[aria-current="step"]')).toHaveText(/Pagar en el banco/);
  await expect(page.getByRole("button", { name: "Descargar lista del banco" })).toHaveCount(0);
  await expect(row).toHaveCount(0);

  // «Marcar como pagados»: the host and amount, checked, with today's date.
  // On a phone first: the dialog's button is reachable, and «Cancelar» changes nothing.
  await page.setViewportSize({ width: 375, height: 812 });
  await batch.getByRole("button", { name: "Marcar como pagados" }).click();
  const dialog = page.getByRole("dialog", { name: "Marcar como pagados" });
  await expectReachable(page, dialog.getByRole("button", { name: "Marcar como pagados" }));
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await batch.getByRole("button", { name: "Marcar como pagados" }).click();
  await expectReachable(page, dialog.getByRole("button", { name: "Marcar como pagados" }));
  const payout = dialog.getByRole("checkbox", { name: new RegExp(workspaceName) });
  await expect(payout).toBeChecked();
  await expectNoViolations(page, "mark payouts paid dialog");
  await dialog.getByRole("button", { name: "Marcar como pagados" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/pagos? marcados? como pagados?\./)).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Lote del / })).toHaveCount(0);
  await expect(page.locator(".payout-history")).toContainText(/anfitri(ón|ones)\s*₡/);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectNoViolations(page, "payouts at 375 px");
});
