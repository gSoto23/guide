import { expect, test } from "@playwright/test";
import { readyPlace, seedBusiness, type BenefitsPlace } from "../helpers/benefits";
import { addStay, publishGuide } from "../helpers/guest";
import { businessIdOf, seedPurchase } from "../helpers/provider";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 033 US1 and US6 (T034): «Resumen» shows the month's network from a seed (two purchases at
 * a business of this run, read as deltas, since earlier specs leave purchases behind), what waits
 * for staff, and sales by business; a past month drops this month's sales. On a phone the bar
 * holds Resumen, Comercios and Compras, and «Más» the other four and the link back (spec 039). Axe at 390 and 1280 px.
 * All data is fictional.
 */

/** Santo Domingo (UTC−4): no other spec puts houses or businesses in the Dominican Republic. */
const SUMMARY_PLACE: BenefitsPlace = {
  country: "DO",
  timeZone: "America/Santo_Domingo",
  pin: { latitude: 18.4861, longitude: -69.9312 },
  zone: { slug: "prueba-e2e-santo-domingo", name: "Prueba Santo Domingo", prefix: "ESD" },
};

/** The part of `GET /api/v1/admin/summary` this spec reads. */
interface SummaryTiles {
  tiles: { purchases: number; salesCrc: number };
}

const money = (crc: number) => new RegExp(`₡${crc.toLocaleString("en-US").replace(/,/g, "\\s")}`);

test("staff read the month's network in «Resumen» and reach every destination (T034)", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Resumen ${tag}`;
  readyPlace(SUMMARY_PLACE);
  seedBusiness(SUMMARY_PLACE, {
    name: soda,
    category: "food",
    discount: 10,
    conditionEs: "En el local",
  });

  await signInAsStaff(page, "admin-resumen");
  const before = (await (await page.request.get("/api/v1/admin/summary")).json()) as SummaryTiles;
  // The staff member's own house, with a stay whose code buys twice: ₡7 000 000 in all.
  const guide = await publishGuide(page, { name: "Casa Resumen", place: SUMMARY_PLACE });
  const stay = await addStay(page, guide, 0);
  seedPurchase(stay.id, businessIdOf(soda), 4_000_000);
  seedPurchase(stay.id, businessIdOf(soda), 3_000_000);

  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page);
  await expect(page.getByText(/^La red en .+, al día \d+$/)).toBeVisible();
  const tiles = page.getByRole("list", { name: "El mes en números" });
  const salesTile = tiles.locator(".stat-tile").filter({ hasText: "Ventas en la red" });
  await expect(salesTile).toContainText(money(before.tiles.salesCrc + 7_000_000));
  await expect(salesTile).toContainText(`${before.tiles.purchases + 2} compras`);
  const sales = page.getByRole("list", { name: "Ventas por comercio" });
  await expect(sales.getByRole("listitem").filter({ hasText: soda })).toContainText(
    money(7_000_000),
  );
  // Two purchases within 10 minutes at one business open a warning; both invoices await review.
  const pending = page.getByRole("region", { name: "Por atender" });
  await expect(pending.getByRole("link", { name: /avisos? de códigos/ })).toBeVisible();
  await expect(pending.getByRole("link", { name: /compras? por revisar/ })).toBeVisible();
  await expectNoViolations(page, "admin summary at 1280 px");

  // A past month: no «al día», and this run's sales are not in it.
  const month = page.getByRole("combobox", { name: "Mes" });
  await month.selectOption({ index: 1 });
  await expect(page.getByText(/^La red en [^,]+$/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Ventas por comercio" })).not.toContainText(
    soda,
  );
  // One network: no «Incluir demo» (spec 039 FR-001).
  await expect(page.getByRole("checkbox", { name: "Incluir demo" })).toHaveCount(0);

  // «Por atender» leads into A4.
  await month.selectOption({ index: 0 });
  await pending.getByRole("link", { name: /compras? por revisar/ }).click();
  await expect(page).toHaveURL(/\/es\/admin\/purchases\/invoices$/);
  await expect(page.getByRole("heading", { name: "Compras", level: 1 })).toBeVisible();

  // On a phone: three destinations and «Más» in the bar; the other four under «Más».
  await page.setViewportSize({ width: 390, height: 844 });
  await openAdmin(page);
  const bar = page.locator(".admin-bottom-bar");
  // Compras may carry its count («7 por atender»), so each name starts the link's text.
  await expect(bar.getByRole("link")).toHaveText([/^Resumen/, /^Comercios/, /^Compras/]);
  await expectNoViolations(page, "admin summary at 390 px");
  await bar.getByRole("button", { name: "Más" }).click();
  const more = page.locator("#admin-more-menu");
  await expect(more.getByRole("link")).toHaveText([
    /^Souvenirs/,
    /^Cobros/,
    /^Pagos/,
    /^Cuentas/,
    "Usuarios",
    "Portal de anfitrión",
  ]);
  await more.getByRole("link", { name: "Cobros" }).click();
  await expect(page).toHaveURL(/\/es\/admin\/collections$/);
  await expect(bar.getByRole("button", { name: "Más" })).toHaveClass(/is-current/);
});
