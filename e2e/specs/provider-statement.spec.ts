import { expect, test } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { querySql, runSql } from "../helpers/db";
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
 * Spec 029 US6 (T054) and spec 031 US1 (T016): Estado is the Dueño's only (founder decision,
 * 2026-12-10): the month's total to pay (each commission rounded half up) and, since spec 039 (the
 * founder's mockups of 2026-12-21), how it comes out: the sales, the commission and its rate, and
 * each purchase's commission, never Guidesk's or the host's share; the invoice, and «Meses
 * anteriores» with each issued statement's state and simulated invoice reference. A Caja has no
 * Estado tab and is sent back to Validar. All data is fictional.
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
    await expect(cajaPhone.getByRole("heading", { name: "Estado", exact: true })).toHaveCount(0);
  }
  await cajaPhone.context().close();

  // The Dueño: the month's total to pay and how it comes out.
  const duenoPhone = await locatedPhone(browser);
  await duenoPhone.goto("/es/provider/statement");
  await signInAsAccess(duenoPhone, dueno);
  await expect(duenoPhone).toHaveURL(/\/es\/provider\/(statement|welcome)$/);
  // Spec 041 FR-028: a Dueño sees today and yesterday; with no redemptions on either, Canjes says
  // so once.
  await duenoPhone.goto("/es/provider/purchases");
  await duenoPhone.getByRole("button", { name: "Canjes", exact: true }).click();
  await expect(duenoPhone.getByText("Todavía no hay canjes.")).toHaveCount(1);
  await expect(duenoPhone.getByRole("heading", { name: "Ayer", level: 2 })).toHaveCount(0);
  await duenoPhone.goto("/es/provider/statement");
  await expect(
    duenoPhone.getByRole("heading", { name: "Estado", exact: true, level: 1 }),
  ).toBeVisible();
  await expect(duenoPhone.getByText(/^Vas a pagar por .+, hasta hoy$/)).toBeVisible();
  // ₡938 + ₡563.
  await expect(duenoPhone.locator(".provider-owed-amount")).toHaveText(/₡1\s501/);
  await expect(duenoPhone.getByText(/Se paga antes del 10, por SINPE o transferencia\./)).toBeVisible();
  const how = duenoPhone.locator(".provider-statement-main .provider-sum-rows");
  await expect(how).toContainText(/Ventas · 1 compra\s*₡18\s750/);
  await expect(how).toContainText(/Comisión, 8\s?%\s*₡1\s501/);
  // Never the split between Guidesk and the host.
  await expect(duenoPhone.getByRole("main").getByText(/anfitri/i)).toHaveCount(0);
  // A phone lists the month's purchases on «Ver la compra».
  const showAll = duenoPhone.getByRole("button", { name: "Ver la compra" });
  const rows = duenoPhone.locator(".provider-statement-table tbody tr");
  await showAll.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/₡18\s750/);
  await expect(rows.first()).toContainText(/₡1\s501/);

  // The invoice opens once the worker has cleaned the photo.
  await expect(async () => {
    await duenoPhone.reload();
    await showAll.click();
    await expect(rows.first().getByRole("link", { name: "Factura" })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 60_000 });
  await expectNoViolationsAtBothSizes(duenoPhone, "provider statement");
  // Spec 039 review: the month's purchases ran past the page's column to the window's edge at
  // 1280 px. They stay inside it at every width, and the open list never widens a phone's page.
  for (const width of [375, 1024, 1280, 1440]) {
    await duenoPhone.setViewportSize({ width, height: 900 });
    const overflow = await duenoPhone.evaluate(() => {
      const column = document.querySelector(".provider-statement-purchases")!;
      const card = column.querySelector(".provider-statement-table")!;
      const edge = card.getBoundingClientRect().right;
      // FR-106: the card clips what runs past it, so each cell's content is measured against the
      // card's 16 px padding, not just the card against its column.
      const cells = [...card.querySelectorAll("th, td")].map((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return {
          past: range.getBoundingClientRect().right - (edge - 16),
          what: cell.outerHTML.slice(0, 160),
        };
      });
      const worst = cells.reduce((a, b) => (b.past > a.past ? b : a));
      const scroller = card.querySelector(".table-scroll")!;
      return {
        card: edge - column.getBoundingClientRect().right,
        cells: worst.past,
        worst: `${worst.what} (scroller ${scroller.scrollWidth}/${scroller.clientWidth})`,
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(overflow.card, `Estado's purchases at ${width} px`).toBeLessThanOrEqual(0.5);
    expect(overflow.cells, `Estado's cells at ${width} px: ${overflow.worst}`).toBeLessThanOrEqual(
      0.5,
    );
    expect(overflow.page, `Estado's sideways scroll at ${width} px`).toBeLessThanOrEqual(0);
  }
  await duenoPhone.setViewportSize({ width: 375, height: 812 });
  const href = await rows.first().getByRole("link", { name: "Factura" }).getAttribute("href");
  const invoice = await duenoPhone.request.get(href!);
  expect(invoice.status()).toBe(200);
  expect(invoice.headers()["content-type"]).toContain("image/webp");

  // «Meses anteriores» and last month's purchase.
  const month = duenoPhone
    .locator("section", { has: duenoPhone.getByRole("heading", { name: "Meses anteriores" }) })
    .locator(".provider-list-row")
    .first();
  await expect(month).toContainText(/Por pagar ₡800/);
  // Spec 039 FR-095: unpaid past its due day (the 10th, Costa Rica time) it reads overdue, as the
  // collections tick will mark it, so what it says depends on the day the test runs.
  const { overdue } = querySql<{ overdue: boolean }>(
    `SELECT extract(day FROM now() AT TIME ZONE 'America/Costa_Rica') > 10 AS overdue`,
  )[0]!;
  await expect(month).toContainText(overdue ? "Vencido" : "Pendiente");
  await month.getByRole("link").click();
  await expect(duenoPhone.getByText(/^Total de /)).toBeVisible();
  await expect(
    duenoPhone.getByText(overdue ? /Vencido desde el 10/ : /Por pagar · vence el 10/),
  ).toBeVisible();
  await expect(duenoPhone.getByText(/hasta hoy/)).toHaveCount(0);
  await duenoPhone.getByRole("button", { name: "Ver la compra" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/₡10\s000/);
  await expect(rows.first()).toContainText(/₡800/);
  await expect(duenoPhone.getByText(/^Factura simulada SIM-\d{6}-\d{6}\./)).toBeVisible();

  // Every issued month, on its own page.
  await duenoPhone.goto("/es/provider/statement/history");
  await expect(
    duenoPhone.getByRole("heading", { name: "Meses anteriores", level: 1 }),
  ).toBeVisible();
  await expect(duenoPhone.locator(".provider-list-row").first()).toContainText(
    overdue ? "Vencido" : "Pendiente",
  );
  await expectNoViolationsAtBothSizes(duenoPhone, "provider statement history");
  await duenoPhone.context().close();
});
