import { expect, test } from "@playwright/test";
import { readyPlace, seedBusiness, type BenefitsPlace } from "../helpers/benefits";
import { runSql } from "../helpers/db";
import { addStay, publishGuide, uniqueEmail } from "../helpers/guest";
import { waitForSubject } from "../helpers/mailpit";
import { businessIdOf, liveCodeOf, seedPurchase } from "../helpers/provider";
import { expectNoViolations, signInAsStaff } from "../helpers/staff";

/**
 * Spec 033 US2 to US5 (T034; spec 039 drawing 05): «Compras». Two purchases with one code at one business
 * within 10 minutes open a warning, which staff mark reviewed with a note; the purchase made away
 * from the business comes first among the invoices, and staff ask its owner about it (the email
 * reaches the mailbox) and mark the other one correct; a guest's report in «Faltantes» is
 * reviewed; «Todas» finds the code's purchases. Axe at 390 and 1280 px. All data is
 * fictional.
 */

/** Cartagena (UTC−5): no other spec puts houses or businesses in Colombia. */
const AUDIT_PLACE: BenefitsPlace = {
  country: "CO",
  timeZone: "America/Bogota",
  pin: { latitude: 10.391, longitude: -75.4794 },
  zone: { slug: "prueba-e2e-cartagena", name: "Prueba Cartagena", prefix: "ECO" },
};

test("staff review warnings, invoices and guest reports in «Compras» (T034)", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Auditoría ${tag}`;
  const owner = uniqueEmail("duena-auditoria");
  readyPlace(AUDIT_PLACE);
  seedBusiness(AUDIT_PLACE, { name: soda, category: "food", discount: 10, conditionEs: "En el local" });
  const businessId = businessIdOf(soda);
  // An owner who has used the panel: «Pedir aclaración» writes to active owners only.
  runSql(
    `INSERT INTO business_access (business_id, email, role, status, activated_at)
     VALUES ($1, lower($2), 'owner', 'active', now())`,
    [businessId, owner],
  );

  await signInAsStaff(page, "admin-auditoria");
  const guide = await publishGuide(page, { name: "Casa Auditoría", place: AUDIT_PLACE });
  const stay = await addStay(page, guide, 0);
  const code = liveCodeOf(stay.id);
  // ₡12 500 at the counter, then ₡48 000 sent from about 1.1 km away.
  seedPurchase(stay.id, businessId, 12_500);
  seedPurchase(stay.id, businessId, 48_000);
  runSql(
    `UPDATE purchase SET latitude = latitude + 0.01 WHERE business_id = $1 AND total_crc = 48000`,
    [businessId],
  );
  // The guest says a third purchase is missing.
  runSql(
    `INSERT INTO missing_purchase_report (workspace_id, benefit_code_id, business_id,
       purchase_date, approx_amount_crc, note)
     SELECT workspace_id, id, $2, current_date, 9000, 'Pagué con tarjeta y no apareció'
       FROM benefit_code WHERE stay_id = $1 AND revoked_at IS NULL`,
    [stay.id, businessId],
  );

  // «Compras» opens on «Por revisar» (spec 039); first «Avisos»: the run's warning, reviewed.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/es/admin/purchases");
  await expect(page).toHaveURL(/\/es\/admin\/purchases\/invoices$/);
  await expect(page.getByRole("heading", { name: "Compras", level: 1 })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Secciones de compras" });
  await expect(tabs.getByRole("link", { name: /^Por revisar \d+$/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await tabs.getByRole("link", { name: /^Avisos \d+$/ }).click();
  await expect(page).toHaveURL(/\/es\/admin\/purchases\/warnings$/);
  const warning = page.locator(".audit-card").filter({ hasText: soda });
  await expect(warning).toContainText("2 compras en el mismo comercio");
  await expect(warning).not.toContainText(code);
  await expectNoViolations(page, "audit warnings at 1280 px");
  await warning.getByRole("button", { name: /^Marcar revisado/ }).click();
  const noteDialog = page.getByRole("dialog", { name: "Marcar revisado" });
  await noteDialog.getByLabel("Nota").fill("Familia de prueba: dos compras normales.");
  await noteDialog.getByRole("button", { name: "Marcar revisado" }).click();
  await expect(noteDialog).toBeHidden();
  await expect(warning).toHaveCount(0);
  await page.getByRole("button", { name: "Revisados" }).click();
  await expect(warning).toContainText("Revisado: Familia de prueba: dos compras normales.");

  // «Por revisar»: the one away from the business comes first of the run's two.
  await tabs.getByRole("link", { name: /^Por revisar/ }).click();
  await expect(page).toHaveURL(/\/es\/admin\/purchases\/invoices$/);
  // Spec 039 review: from 1024 px the first purchase is open beside the list, the address unchanged,
  // and «Exportar» downloads the list.
  await expect(page.locator(".list-detail-list .purchase-row").first()).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator(".invoice-panel").getByRole("heading", { level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/\/es\/admin\/purchases\/invoices$/);
  await expect(page.getByRole("link", { name: "Exportar" })).toHaveAttribute(
    "href",
    "/api/v1/admin/purchases/export?tab=invoices",
  );
  const rows = page.locator(".list-detail-list .purchase-row").filter({ hasText: soda });
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(/Lejos del comercio, \d+,\d km/);
  await rows.first().click();
  await expect(page).toHaveURL(/\/invoices\?id=[0-9a-f-]{36}$/);
  const panel = page.locator(".invoice-panel");
  await expect(panel.getByRole("heading", { level: 2, name: soda })).toBeVisible();
  await expect(panel).toContainText(/Monto registrado\s*₡48\s000/);
  await expect(panel).toContainText(/Se registró a \d+,\d km del comercio\./);
  await expect(panel).toContainText(/Registrada por\s*Caja|Registrada por\s*Dueño/);
  await expect(panel).not.toContainText(code);
  await expectNoViolations(page, "audit invoice panel at 1280 px");
  await panel.getByRole("button", { name: "Pedir aclaración" }).click();
  const ask = page.getByRole("dialog", { name: `Pedir aclaración a ${soda}` });
  await ask.getByLabel("Pregunta para el comercio").fill("¿Se registró desde el local?");
  await ask.getByRole("button", { name: "Enviar pregunta" }).click();
  await expect(ask).toBeHidden();
  await expect(panel).toContainText("Aclaración pedida");
  await expect(panel).toContainText("Pregunta: ¿Se registró desde el local?");
  await waitForSubject(owner, `${soda}: una pregunta sobre una compra`);

  // The purchase at the counter is fine.
  const counter = page
    .locator(".list-detail-list .purchase-row")
    .filter({ hasText: soda })
    .filter({ hasText: /₡12\s500/ });
  await counter.click();
  await expect(panel).toContainText(/Monto registrado\s*₡12\s500/);
  await expect(panel).toContainText("En el comercio ✓");
  await panel.getByRole("button", { name: "La foto coincide" }).click();
  await expect(panel.locator(".audit-review")).toContainText("Factura correcta");
  await expect(panel.getByRole("button", { name: "La foto coincide" })).toHaveCount(0);

  // «Faltantes»: the guest's report, reviewed.
  await tabs.getByRole("link", { name: /^Faltantes/ }).click();
  const report = page.locator(".audit-card").filter({ hasText: soda });
  await expect(report).toContainText("Nota del huésped: Pagué con tarjeta y no apareció");
  await expect(report).toContainText(/cerca de ₡9\s000/);
  await expectNoViolations(page, "audit reports at 1280 px");
  await report.getByRole("button", { name: /^Marcar revisado/ }).click();
  await noteDialog.getByLabel("Nota").fill("La compra se registró después con otro monto.");
  await noteDialog.getByRole("button", { name: "Marcar revisado" }).click();
  await expect(report).toHaveCount(0);
  await page.getByRole("button", { name: "Revisados" }).click();
  await expect(report).toContainText("Revisado: La compra se registró después con otro monto.");

  // «Todas»: the typed code finds both purchases, across months.
  await tabs.getByRole("link", { name: "Todas", exact: true }).click();
  await page.getByLabel("Código", { exact: true }).fill(code.toLowerCase());
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL(/\/all\?codeId=[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: /^Compras del código / })).toBeVisible();
  await expect(page.locator(".list-detail-list .purchase-row")).toHaveCount(2);
  await expectNoViolations(page, "audit all purchases at 1280 px");

  // On a phone the panel is its own page, with a way back to the list.
  await page.setViewportSize({ width: 390, height: 844 });
  await tabs.getByRole("link", { name: /^Por revisar/ }).click();
  await expect(page.locator(".list-detail-list")).toBeVisible();
  await expectNoViolations(page, "audit invoices at 390 px");
  await page.locator(".list-detail-list .purchase-row").first().click();
  await expect(page.locator(".list-detail-list")).toBeHidden();
  await expect(panel.getByRole("heading", { level: 2 })).toBeVisible();
  await expectNoViolations(page, "audit invoice panel at 390 px");
  await panel.getByRole("link", { name: "Volver a la lista" }).click();
  await expect(page.locator(".list-detail-list")).toBeVisible();
});
