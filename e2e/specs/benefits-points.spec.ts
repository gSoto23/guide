import { expect, test, type Browser } from "@playwright/test";
import {
  addPoints,
  POINTS_PLACE,
  readyPlace,
  seedBusiness,
  stayLink,
} from "../helpers/benefits";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, expectNoViolationsAtBothSizes } from "../helpers/staff";
import { expectWholeWords } from "../helpers/text";

/**
 * Spec 028 US4 and US5 (T049, T053): «Mis puntos» and «¿Falta una compra?». The stay link shows the
 * balance and the entries (written straight to the ledger, as purchases come in spec 030), the
 * redeem page shows the shortfall per souvenir, and the property link only says where points show.
 * The missing-purchase sheet opens, says what is wrong, sends, and gives focus back. All data is
 * fictional.
 */

/** Today in Costa Rica (UTC−6), as YYYY-MM-DD. */
const today = () => new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10);

async function guestPage(browser: Browser) {
  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 375, height: 812 } });
  return context.newPage();
}

test("Mis puntos, Canjear puntos and «¿Falta una compra?» (spec 028 T049, T053)", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const tag = `${Date.now() % 1_000_000}`;
  const pulperia = `Pulpería Prueba ${tag}`;
  const shop = `Artesanías Prueba ${tag}`;
  readyPlace(POINTS_PLACE);
  seedBusiness(POINTS_PLACE, {
    name: pulperia,
    category: "food",
    discount: 8,
    conditionEs: "En toda la tienda",
  });
  seedBusiness(POINTS_PLACE, {
    name: shop,
    category: "souvenirs",
    discount: 5,
    conditionEs: "En artesanías",
    souvenir: { name: `Hamaca ${tag}`, points: 200 },
  });
  await signIn(page, uniqueEmail("benefits-points"));
  const guide = await publishGuide(page, { name: "Casa Cedro", place: POINTS_PLACE });
  const stay = await addStay(page, guide, 0);
  // Two purchases and one redemption: 145 points.
  addPoints(stay.id, [120, 45, -20]);

  // The property link: points show only with the stay link.
  const shared = await guestPage(browser);
  await shared.goto(await propertyLink(page, guide));
  await shared.goto(`${shared.url()}/benefits/points`);
  await expect(shared.getByRole("heading", { name: "Mis puntos", level: 1 })).toBeVisible();
  await expect(shared.getByText("Tus puntos se ven con tu enlace de estadía").first()).toBeVisible();
  await expect(shared.locator("[data-benefits-entries] li")).toHaveCount(0);
  await expect(shared.getByRole("button", { name: /¿Falta una compra\?/ })).toBeHidden();
  // Spec 036b FR-020 (G-14): no stay, no points to redeem, so no «Canjear puntos».
  await expect(shared.getByRole("link", { name: "Canjear puntos" })).toBeHidden();
  // AC-SEC-001: no report form in the page, only its inert template.
  await expect(shared.locator("#report-form")).toHaveCount(0);
  await expectNoViolations(shared, "points on the property link");
  await shared.context().close();

  // The stay link: the balance and the entries.
  const guest = await guestPage(browser);
  await guest.goto(await stayLink(page, guide, stay.id));
  await expect(guest).toHaveURL(/\/es$/);
  const points = `${guest.url()}/benefits/points`;
  await guest.goto(points);
  await expect(guest.getByText("Tienes 145 puntos").first()).toBeVisible();
  const entries = guest.locator("[data-benefits-entries] li");
  await expect(entries).toHaveCount(3);
  await expect(entries.filter({ hasText: "+120 puntos" })).toContainText("Compra");
  await expect(entries.filter({ hasText: "+45 puntos" })).toContainText("Compra");
  await expect(entries.filter({ hasText: "−20 puntos" })).toContainText("Canje");
  await expect(guest.getByText("1 punto por cada ₡1.000 de compra")).toBeVisible();
  await expectNoViolationsAtBothSizes(guest, "Mis puntos");

  // Spec 036b FR-039: a long business name beside its day, amount and points keeps whole words.
  const named = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 320, height: 812 },
    serviceWorkers: "block",
    storageState: await guest.context().storageState(),
  });
  await named.route("**/benefits/me?*", async (route) => {
    const response = await route.fetch();
    const me = (await response.json()) as { points: { entries: object[] } };
    me.points.entries = me.points.entries.map((entry) => ({
      ...entry,
      businessName: "Marisquería y Artesanía El Guayabo",
      amountCrc: 120_500,
    }));
    await route.fulfill({ response, json: me });
  });
  const names = await named.newPage();
  await names.goto(points);
  await expect(names.locator("[data-benefits-entries] li").first()).toContainText("₡120");
  for (const width of [320, 390, 1280]) {
    await names.setViewportSize({ width, height: 812 });
    await expectWholeWords(names, "[data-benefits-entries]", `Mis puntos at ${width} px`);
  }
  await named.close();

  // Canjear puntos: where, the catalog, and what is missing for each souvenir.
  await guest.getByRole("link", { name: "Canjear puntos" }).click();
  await expect(guest.getByRole("heading", { name: "Canjear puntos", level: 1 })).toBeVisible();
  await expect(guest.getByText(shop).first()).toBeVisible();
  const hamaca = guest.locator("[data-benefits-missing]").filter({ hasText: "Te faltan 55" });
  await expect(hamaca).toBeVisible();
  await expectNoViolationsAtBothSizes(guest, "Canjear puntos");
  // Spec 038 FR-003: «Cómo llegar» opens the shop's page at its address, under the bar.
  await guest.getByRole("link", { name: "Cómo llegar" }).first().click();
  await expect(guest).toHaveURL(/\/benefits\/[0-9a-f-]{36}#business-address$/);
  const heading = guest.getByRole("heading", { name: "Dirección", level: 2 });
  await expect(heading).toBeInViewport();
  const bar = (await guest.locator("#bar").boundingBox())!;
  expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);

  // «¿Falta una compra?»: the sheet names each empty field, sends, and keeps focus in the sheet
  // (FR-023, WCAG 3.3.1).
  await guest.goto(points);
  const open = guest.getByRole("button", { name: "¿Falta una compra? Avísanos y la revisamos" });
  await open.click();
  const sheet = guest.getByRole("dialog", { name: "¿Falta una compra?" });
  await expect(sheet).toBeVisible();
  // Spec 040 FR-A01: the sheet opens with its title focused, not its ✕.
  await expect(sheet.getByRole("heading", { name: "¿Falta una compra?" })).toBeFocused();
  await sheet.getByRole("button", { name: "Enviar" }).click();
  const business = sheet.getByLabel("Comercio");
  await expect(business).toBeFocused();
  await expect(business).toHaveAttribute("aria-invalid", "true");
  await expect(business).toHaveAccessibleDescription("Elige el comercio de la compra.");
  await expect(sheet.getByLabel("Fecha de la compra")).toHaveAccessibleDescription(
    "Elige el día de la compra.",
  );
  await business.selectOption({ label: pulperia });
  await sheet.getByLabel("Fecha de la compra").fill(today());
  const amount = sheet.getByLabel("Monto aproximado (₡)");
  await amount.fill("0");
  await sheet.getByRole("button", { name: "Enviar" }).click();
  await expect(amount).toBeFocused();
  await expect(amount).toHaveAccessibleDescription("Escribe un monto entre ₡1 y ₡5.000.000.");
  await expect(business).not.toHaveAttribute("aria-invalid", "true");
  await expectNoViolationsAtBothSizes(guest, "missing-purchase sheet with an error");
  await amount.fill("8500");
  await sheet.getByLabel("Nota (opcional)").fill("Pagué en efectivo.");
  await sheet.getByRole("button", { name: "Enviar" }).click();
  const sent = sheet.getByRole("status");
  await expect(sent).toHaveText("Lo revisamos. Gracias por avisar.");
  await expect(sent).toBeFocused();
  await guest.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(open).toBeFocused();
  await guest.context().close();
});
