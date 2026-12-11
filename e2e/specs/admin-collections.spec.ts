import { expect, test, type Locator } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { runSql } from "../helpers/db";
import { businessIdOf, PROVIDER_PLACE } from "../helpers/provider";
import { expectNoViolations, expectReachable, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 031 US2 (T021): «Cobros a comercios» lists last month's statements with what needs staff
 * first; staff record a call, mark a statement paid by SINPE Móvil, record that Guidesk paid a shop,
 * and undo a payment, with axe at 375 and 1280 px. The statements are inserted as the month close
 * would; all data is fictional.
 */

/** Last month in Costa Rica, and its statements' due date (the 10th of this month). */
const LAST_MONTH = `to_char(date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica')
  - interval '1 day', 'YYYY-MM')`;
const DUE_ON = `(date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica') + interval '9 days')::date`;

function aStatement(businessId: string, commission: number, credits: number, overdue: boolean): void {
  runSql(
    `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc, commission_crc,
       credits_crc, total_crc, invoice_reference, status, due_on, issued_at, reminder_1_at,
       reminder_2_at)
     VALUES ($1, ${LAST_MONTH}, 2, 40000, $2::int, $3::int, $4::int,
       'SIM-' || replace(${LAST_MONTH}, '-', '') || '-' || lpad((random() * 999999)::int::text, 6, '0'),
       $5, ${DUE_ON}, now() - interval '3 days', $6::timestamptz, $6::timestamptz)
     ON CONFLICT (business_id, month) DO NOTHING`,
    [
      businessId,
      commission,
      credits,
      commission - credits,
      overdue ? "overdue" : "sent",
      overdue ? new Date(Date.now() - 86_400_000).toISOString() : null,
    ],
  );
}

test("staff collect last month's statements from «Cobros a comercios» (T021)", async ({ page }) => {
  test.setTimeout(240_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Cobro ${tag}`;
  const shop = `Tienda Cobro ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name: soda, category: "food", discount: 10, conditionEs: "En el local" });
  seedBusiness(PROVIDER_PLACE, { name: shop, category: "souvenirs", discount: 5, conditionEs: "En caja" });
  aStatement(businessIdOf(soda), 4_750, 0, true);
  aStatement(businessIdOf(shop), 500, 3_500, false);

  await signInAsStaff(page, "admin-cobros");
  // On a phone each money dialog's button is reachable; «Cancelar» leaves things as they were.
  await page.setViewportSize({ width: 375, height: 812 });
  await openAdmin(page, "/collections");
  const sodaCard = page.locator(".ledger-rows li").filter({ hasText: soda });
  const shopCard = page.locator(".ledger-rows li").filter({ hasText: shop });
  async function expectDialogReachable(card: Locator, opener: RegExp, confirm: string) {
    await card.getByRole("button", { name: opener }).click();
    const opened = page.getByRole("dialog");
    await expectReachable(page, opened.getByRole("button", { name: confirm }));
    await opened.getByRole("button", { name: "Cancelar" }).click();
    await expect(opened).toBeHidden();
  }
  await expectDialogReachable(sodaCard, /^Marcar pagado/, "Marcar pagado");
  await expectDialogReachable(sodaCard, /^Registrar llamada/, "Guardar llamada");

  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/collections");
  await expect(page.getByRole("heading", { name: "Cobros a comercios", level: 1 })).toBeVisible();
  await expect(page.getByText(/^Estados de cuenta enviados el .+ · vencen el día 10$/)).toBeVisible();
  await expect(page.getByText(/^Comisiones · \d+ comercios?$/)).toBeVisible();
  await expectNoViolations(page, "collections at 1280 px");

  const sodaRow = page.locator(".ledger-table tbody tr").filter({ hasText: soda });
  const shopRow = page.locator(".ledger-table tbody tr").filter({ hasText: shop });
  await expect(sodaRow).toContainText("Llamar");
  await expect(sodaRow).toContainText("2 recordatorios enviados");
  await expect(sodaRow).toContainText(/SIM-\d{6}-\d{6}/);
  await expect(shopRow).toContainText("Guidesk le paga");
  await expect(shopRow).toContainText(/-₡3\s000/);

  // A call after the second reminder.
  await sodaRow.getByRole("button", { name: /^Registrar llamada/ }).click();
  const callDialog = page.getByRole("dialog");
  await callDialog.getByLabel("Nota").fill("Paga el viernes por SINPE");
  await expectNoViolations(page, "call dialog");
  await callDialog.getByRole("button", { name: "Guardar llamada" }).click();
  await expect(sodaRow).toContainText(/Llamado el .+: Paga el viernes por SINPE/);

  // The business pays by SINPE Móvil; the passkey sign-in is recent, so no prompt.
  await sodaRow.getByRole("button", { name: /^Marcar pagado/ }).click();
  const payDialog = page.getByRole("dialog");
  await expect(payDialog.getByRole("heading", { name: `Marcar pagado: ${soda}` })).toBeVisible();
  await expect(payDialog.getByRole("radio", { name: "SINPE Móvil" })).toBeChecked();
  await expectNoViolations(page, "mark paid dialog");
  await expectReachable(page, payDialog.getByRole("button", { name: "Marcar pagado" }));
  await payDialog.getByRole("button", { name: "Marcar pagado" }).click();
  await expect(sodaRow).toContainText(/Pagado el \d+ \w+/);

  // Guidesk pays the shop its credits.
  await shopRow.getByRole("button", { name: /^Registrar pago de Guidesk/ }).click();
  await page.getByRole("dialog").getByRole("radio", { name: "Transferencia" }).check();
  await page.getByRole("dialog").getByRole("button", { name: "Marcar pagado" }).click();
  await expect(shopRow).toContainText(/Guidesk le pagó el \d+ \w+/);

  // A payment marked by mistake goes back to waiting for staff.
  await sodaRow.getByRole("button", { name: /^Deshacer pago/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deshacer pago" }).click();
  await expect(sodaRow).toContainText(/Llamar|Vencido|Por pagar/);
  await expect(sodaRow.getByRole("button", { name: /^Marcar pagado/ })).toBeVisible();

  await expect(page.getByRole("link", { name: "Exportar para contabilidad" })).toHaveAttribute(
    "href",
    /\/api\/v1\/admin\/collections\/export\?month=\d{4}-\d{2}$/,
  );

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(sodaCard).toBeVisible();
  await expectDialogReachable(shopCard, /^Deshacer pago/, "Deshacer pago");
  // From the top: axe measures controls that sit under the fixed bottom bar at that scroll.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectNoViolations(page, "collections at 375 px");
});
