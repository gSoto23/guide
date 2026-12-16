import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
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
 * Spec 029 US4 (T046): without signal, a purchase is kept on the phone, the banner says so on
 * every tab, and it is sent by itself when the connection comes back. A purchase another phone
 * registered first is refused with «Ya se registró desde otro teléfono» and can be discarded. A
 * server error while online is shown as an error and keeps nothing on the phone (found on
 * staging); a session that ended keeps the purchase on the phone until the person signs in again.
 * All data is fictional.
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

/** Fills the purchase form opened from a validation. */
async function fillPurchase(caja: Page, total: string) {
  await expect(caja.getByRole("heading", { name: "Registrar compra", level: 1 })).toBeVisible();
  await caja.getByLabel("Monto total, antes del descuento").fill(total);
  await caja
    .locator('input[type="file"]')
    .setInputFiles({ name: "factura.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(caja) });
  await expect(caja.getByText(/^Foto tomada · /)).toBeVisible();
}

test("a purchase kept without signal, sent when it comes back, and a conflict (T046)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Sodita Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const businessId = businessIdOf(name);
  const first = uniqueEmail("caja-sin-senal");
  const second = uniqueEmail("caja-otro-telefono");
  createAccess(businessId, first, "cashier");
  createAccess(businessId, second, "cashier");

  await signIn(page, uniqueEmail("anfitrion-sin-senal"));
  const guide = await publishGuide(page, { name: "Casa Malecón", place: PROVIDER_PLACE });
  const sent = liveCodeOf((await addStay(page, guide, 0)).id);
  const taken = liveCodeOf((await addStay(page, guide, -1)).id);

  // Validated online, registered offline: kept on the phone.
  const caja = await phone(browser);
  await caja.goto(`/v/${sent}`);
  await signInAsAccess(caja, first);
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await fillPurchase(caja, "12500");
  await caja.context().setOffline(true);
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Guardada en el teléfono", level: 1 })).toBeVisible();
  // V1 FD 31: the page already says it, so the banner does not repeat it here.
  await expect(caja.getByText("1 compra por enviar")).toHaveCount(0);
  await expect(caja.getByRole("link", { name: "Validar otro código" })).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider purchase kept");

  // Back online: sent by itself within 30 s, and the same page says it is registered.
  await caja.context().setOffline(false);
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible({
    timeout: 35_000,
  });
  await caja.getByRole("link", { name: "Ver en Compras" }).click();
  const registered = caja.locator("section", { hasText: "Registradas hoy" });
  await expect(registered.locator(".provider-rows li").filter({ hasText: sent })).toContainText(
    /₡12\s500/,
  );

  // A second validation, kept offline, while another phone registers it from Compras.
  await caja.goto(`/es/provider/validate/${taken}`);
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await fillPurchase(caja, "8000");
  await caja.context().setOffline(true);
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Guardada en el teléfono", level: 1 })).toBeVisible();

  const other = await phone(browser);
  await other.goto("/es/provider/purchases");
  await signInAsAccess(other, second);
  await expect(other).toHaveURL(/\/es\/provider\/(purchases|welcome)$/);
  await other.goto("/es/provider/purchases");
  await other
    .locator("section", { hasText: "Validados sin registrar" })
    .locator(".provider-rows li")
    .filter({ hasText: taken })
    .getByRole("link", { name: "Registrar" })
    .click();
  await fillPurchase(other, "8000");
  await other.getByRole("button", { name: "Registrar compra" }).click();
  await expect(other.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
  await other.context().close();

  // The first phone comes back: its copy is refused, says why, and is discarded.
  await caja.context().setOffline(false);
  await caja.getByRole("link", { name: "Ver en Compras" }).click();
  const queued = caja.locator("section", { hasText: "Por enviar" });
  await expect(queued).toContainText("No se envió: Ya se registró desde otro teléfono.", {
    timeout: 35_000,
  });
  await expect(caja.getByText(/compras? por enviar$/)).toBeHidden();
  await expectNoViolationsAtBothSizes(caja, "provider refused purchase");
  await queued.getByRole("button", { name: "Descartar" }).click();
  await expect(queued).toBeHidden();
  await caja.context().close();
});

test("a server error while online shows an error and keeps nothing on the phone", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Soda Error ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const email = uniqueEmail("caja-error");
  createAccess(businessIdOf(name), email, "cashier");
  await signIn(page, uniqueEmail("anfitrion-error"));
  const guide = await publishGuide(page, { name: "Casa Error", place: PROVIDER_PLACE });
  const code = liveCodeOf((await addStay(page, guide, 0)).id);

  const caja = await phone(browser);
  await caja.goto(`/v/${code}`);
  await signInAsAccess(caja, email);
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await fillPurchase(caja, "12000");
  // The API answers 500 to the purchase, as it did on staging: an answer, not a lost signal.
  const isPurchase = (url: URL) => /\/businesses\/[^/]+\/purchases$/.test(url.pathname);
  await caja.route(isPurchase, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 500,
          contentType: "application/problem+json",
          body: JSON.stringify({ code: "internal_error" }),
        })
      : route.continue(),
  );
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("main").getByRole("alert")).toHaveText(
    "No se pudo registrar. Inténtalo de nuevo.",
  );
  await expect(caja.getByRole("heading", { name: "Guardada en el teléfono" })).toHaveCount(0);
  await expect(caja.getByText(/compras? por enviar$/)).toHaveCount(0);
  // The form keeps the amount and the photo; the next tap registers the purchase once.
  await caja.unroute(isPurchase);
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
  await expect(caja.getByText(/compras? por enviar$/)).toHaveCount(0);
  await caja.context().close();
});

test("a session that ended keeps the purchase on the phone until it can be sent", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Soda Sesion ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const email = uniqueEmail("caja-sesion");
  createAccess(businessIdOf(name), email, "cashier");
  await signIn(page, uniqueEmail("anfitrion-sesion"));
  const guide = await publishGuide(page, { name: "Casa Sesion", place: PROVIDER_PLACE });
  const code = liveCodeOf((await addStay(page, guide, 0)).id);

  const caja = await phone(browser);
  await caja.goto(`/v/${code}`);
  await signInAsAccess(caja, email);
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await fillPurchase(caja, "9000");
  // The API answers 401 to the purchase, as when the session ends while the form is open.
  const isPurchase = (url: URL) => /\/businesses\/[^/]+\/purchases$/.test(url.pathname);
  await caja.route(isPurchase, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 401,
          contentType: "application/problem+json",
          body: JSON.stringify({ code: "unauthenticated" }),
        })
      : route.continue(),
  );
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Guardada en el teléfono", level: 1 })).toBeVisible();
  await expect(caja.getByText("Tu sesión se cerró. Entra de nuevo y se envía sola.")).toBeVisible();
  await expect(caja.getByRole("link", { name: "Entrar de nuevo" })).toHaveAttribute(
    "href",
    "/es/provider/sign-in",
  );
  await expect(caja.getByText("1 compra por enviar")).toHaveCount(0);
  await expectNoViolationsAtBothSizes(caja, "provider purchase kept signed out");

  // Any other page of the panel says it is waiting (V1 FD 31: only the saved page does not).
  await caja.getByRole("link", { name: "Validar otro código" }).click();
  await expect(caja.getByText("1 compra por enviar")).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider queue banner");

  // Once the session answers again, the kept purchase goes through, once.
  await caja.unroute(isPurchase);
  await caja.getByRole("button", { name: "Enviar ahora" }).click();
  await expect(caja.getByText("1 compra por enviar")).toBeHidden({ timeout: 35_000 });
  await caja.goto("/es/provider/purchases");
  const registered = caja.locator("section", { hasText: "Registradas hoy" });
  await expect(registered.locator(".provider-rows li").filter({ hasText: code })).toHaveCount(1);
  await caja.context().close();
});
