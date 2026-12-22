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
 * 80 of them with each souvenir's stepper (spec 039); a souvenir over the balance says «No
 * alcanza» and cannot be chosen. All data is fictional.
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

  // The shop validates the code (its purchase form, spec 039) and redeems.
  const shop = await locatedPhone(browser);
  await shop.goto(`/v/${code}`);
  await signInAsAccess(shop, cajaTienda);
  await expect(shop.getByText("Código válido")).toBeVisible();
  await expect(shop.locator(".provider-code-stats")).toContainText(/Puntos del huésped\s*120/);
  await shop.getByRole("link", { name: "Canjear puntos" }).click();
  await expect(shop.getByRole("heading", { name: "Canjear puntos", level: 1 })).toBeVisible();
  await expect(shop.getByRole("link", { name: "Volver a la compra" })).toBeVisible();
  await expect(shop.locator(".provider-redeem .provider-sum-rows").first()).toContainText(
    /Tiene\s*120 puntos/,
  );

  // One of each souvenir; one over the balance says «No alcanza» and has no stepper.
  const hamaca = shop.locator(".souvenir-option", { hasText: `Hamaca ${tag}` });
  await expect(hamaca).toContainText("No alcanza");
  await expect(hamaca.getByRole("button")).toHaveCount(0);
  await shop.getByRole("button", { name: `Agregar Taza ${tag}` }).click();
  await shop.getByRole("button", { name: `Agregar Pulsera ${tag}` }).click();
  await expect(shop.getByRole("button", { name: `Agregar Taza ${tag}` })).toBeDisabled();
  const totals = shop.getByRole("status").locator(".provider-sum-rows");
  await expect(totals).toContainText(/Va a usar\s*80 puntos/);
  await expect(totals).toContainText(/Le quedan\s*40 puntos/);
  await expect(hamaca).toContainText("No alcanza");
  await expectNoViolationsAtBothSizes(shop, "provider redeem");

  await shop.getByRole("button", { name: "Canjear 80 puntos" }).click();
  await expect(shop.getByRole("heading", { name: "Canje registrado", level: 1 })).toBeVisible();
  await expect(shop.locator(".provider-done .provider-sum-rows")).toContainText(
    /Le quedan\s*40 puntos/,
  );
  // What Guidesk pays for it is the Dueño's, on Estado (founder decision, 2026-12-10).
  await expect(shop.getByText("Guidesk lo reconoce en el estado de cuenta del comercio.")).toBeVisible();
  await expect(shop.getByRole("main").getByText(/₡/)).toHaveCount(0);
  await expectNoViolationsAtBothSizes(shop, "provider redeem done");
  await shop.context().close();
});
