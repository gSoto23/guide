import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { runSql } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { drawnPhoto } from "../helpers/photo";
import {
  businessIdOf,
  createAccess,
  liveCodeOf,
  PROVIDER_PLACE,
  signInAsAccess,
} from "../helpers/provider";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 029 US5 (T050): a guest earns 120 points with two purchases, then a souvenir shop redeems
 * 80 of them; a souvenir over the balance says «No alcanza» and cannot be chosen. All data is
 * fictional.
 */

async function phone(browser: Browser) {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
    geolocation: {
      latitude: PROVIDER_PLACE.pin.latitude,
      longitude: PROVIDER_PLACE.pin.longitude,
      accuracy: 20,
    },
    permissions: ["geolocation"],
  });
  return context.newPage();
}

/** Validates the code on a signed-in cashier's phone and registers a purchase of `total`. */
async function purchase(caja: Page, code: string, total: string) {
  await caja.goto(`/es/provider/validate/${code}`);
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await caja.getByLabel("Monto total, antes del descuento").fill(total);
  await caja
    .locator('input[type="file"]')
    .setInputFiles({ name: "factura.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(caja) });
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
}

test("a shop redeems 80 of 120 points, and «No alcanza» blocks the rest (T050)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const fonda = `Fonda Prueba ${tag}`;
  const tienda = `Tienda Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name: fonda, category: "food", discount: 10, conditionEs: "En el local" });
  seedBusiness(PROVIDER_PLACE, {
    name: tienda,
    category: "souvenirs",
    discount: 5,
    conditionEs: "En artesanías",
    souvenir: { name: `Hamaca ${tag}`, points: 150 },
  });
  runSql(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc)
     SELECT b.id, s.name, s.points, 1000 FROM business b,
       (VALUES ($2::text, 30), ($3::text, 50)) AS s(name, points)
     WHERE b.name = $1`,
    [tienda, `Taza ${tag}`, `Pulsera ${tag}`],
  );
  const cajaFonda = uniqueEmail("caja-fonda");
  const cajaTienda = uniqueEmail("caja-tienda");
  createAccess(businessIdOf(fonda), cajaFonda, "cashier");
  createAccess(businessIdOf(tienda), cajaTienda, "cashier");

  await signIn(page, uniqueEmail("anfitrion-canje"));
  const guide = await publishGuide(page, { name: "Casa Catedral", place: PROVIDER_PLACE });
  const code = liveCodeOf((await addStay(page, guide, 0)).id);

  // Two purchases: ₡70 000 and ₡50 000, 120 points.
  const fondaPhone = await phone(browser);
  await fondaPhone.goto("/es/provider");
  await signInAsAccess(fondaPhone, cajaFonda);
  await expect(fondaPhone).toHaveURL(/\/es\/provider(\/welcome)?$/);
  await purchase(fondaPhone, code, "70000");
  await purchase(fondaPhone, code, "50000");
  await fondaPhone.context().close();

  // The shop validates the code and redeems.
  const shop = await phone(browser);
  await shop.goto(`/v/${code}`);
  await signInAsAccess(shop, cajaTienda);
  await expect(shop.getByRole("heading", { name: "Código válido", level: 1 })).toBeVisible();
  await expect(shop.getByText("Tiene 120 puntos")).toBeVisible();
  await shop.getByRole("link", { name: "Canjear puntos" }).click();
  await expect(shop.getByRole("heading", { name: "Canjear puntos", level: 1 })).toBeVisible();
  await expect(shop.locator(".provider-redeem-points")).toHaveText("120 puntos");

  const hamaca = shop.getByRole("checkbox", { name: new RegExp(`Hamaca ${tag}`) });
  await expect(hamaca).toBeDisabled();
  await expect(shop.locator(".souvenir-option", { hasText: `Hamaca ${tag}` })).toContainText(
    "No alcanza",
  );
  await shop.getByRole("checkbox", { name: new RegExp(`Taza ${tag}`) }).check();
  await shop.getByRole("checkbox", { name: new RegExp(`Pulsera ${tag}`) }).check();
  await expect(shop.getByText("2 souvenirs · 80 puntos · Quedan 40 puntos")).toBeVisible();
  await expect(hamaca).toBeDisabled();
  await expectNoViolationsAtBothSizes(shop, "provider redeem");

  await shop.getByRole("button", { name: "Canjear 80 puntos" }).click();
  await expect(shop.getByRole("heading", { name: "Canje registrado", level: 1 })).toBeVisible();
  await expect(shop.getByText("Le quedan 40 puntos")).toBeVisible();
  await expect(shop.getByText(/Guidesk te paga ₡2\s000 por el canje/)).toBeVisible();
  await expectNoViolationsAtBothSizes(shop, "provider redeem done");
  await shop.context().close();
});
