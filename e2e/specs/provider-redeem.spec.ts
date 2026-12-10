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
 * Spec 029 US5 (T050): a guest earns 120 points with two purchases, then a souvenir shop redeems
 * 80 of them; a souvenir over the balance says «No alcanza» and cannot be chosen. All data is
 * fictional.
 */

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
  const fondaPhone = await locatedPhone(browser);
  await fondaPhone.goto("/es/provider");
  await signInAsAccess(fondaPhone, cajaFonda);
  await expect(fondaPhone).toHaveURL(/\/es\/provider(\/welcome)?$/);
  await registerPurchase(fondaPhone, code, "70000");
  await registerPurchase(fondaPhone, code, "50000");
  await fondaPhone.context().close();

  // The shop validates the code and redeems.
  const shop = await locatedPhone(browser);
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
  // What Guidesk pays for it is the Dueño's, on Estado (founder decision, 2026-12-10).
  await expect(shop.getByText("Guidesk lo reconoce en el estado de cuenta del comercio.")).toBeVisible();
  await expect(shop.getByRole("main").getByText(/₡/)).toHaveCount(0);
  await expectNoViolationsAtBothSizes(shop, "provider redeem done");
  await shop.context().close();
});
