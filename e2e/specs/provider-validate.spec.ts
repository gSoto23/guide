import { expect, test, type Browser } from "@playwright/test";
import { readyPlace, seedBusiness } from "../helpers/benefits";
import { querySql, runSql } from "../helpers/db";
import { costaRicaDay } from "../helpers/extras";
import { latestCodeFor, waitForSubject } from "../helpers/mailpit";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import {
  businessIdOf,
  createAccess,
  endedCodeOf,
  liveCodeOf,
  PROVIDER_PLACE,
  randomPart,
  signInAsAccess,
} from "../helpers/provider";
import { expectNoViolationsAtBothSizes, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 029 US1 and US2 (T025, T031): a business access signs in on the provider page with an
 * emailed code, sees the welcome once and becomes «Activa» in A2; an email without access sees
 * the no-access page. The guest's QR link opens the result after sign-in; a typed short code of a
 * future stay is valid, an expired and an unknown code answer; five unknown codes lock the access.
 * All data is fictional.
 */

async function phone(browser: Browser) {
  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 375, height: 812 } });
  return context.newPage();
}

test("a business access signs in, sees the welcome once and is active in A2 (T025)", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Soda Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 10, conditionEs: "En el local" });
  const businessId = businessIdOf(name);
  const email = uniqueEmail("caja-e2e");
  createAccess(businessId, email, "cashier");

  const caja = await phone(browser);
  await caja.goto("/es/provider");
  await expect(caja.getByRole("heading", { name: "Entra a tu panel", level: 1 })).toBeVisible();
  await expect(caja.getByText("Guidesk para comercios")).toBeVisible();
  await expect(caja.getByRole("button", { name: "Entrar con passkey" })).toHaveCount(0);
  // Spec 036b FR-022 (V2b-1 = A): text written for businesses, and no link to ask for access.
  await expect(caja.locator(".auth-tagline")).toHaveText(
    "Huéspedes de las casas cercanas, directo a tu comercio.",
  );
  await expect(
    caja.getByText("¿Tu comercio aún no está en la red? Escríbele a tu contacto de Guidesk."),
  ).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider sign-in");
  await signInAsAccess(caja, email);

  await expect(caja).toHaveURL(/\/es\/provider\/welcome$/);
  await expect(caja.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(caja.getByText(/10\s?% de descuento al huésped/)).toBeVisible();
  // The guest's offer only: no commission (founder decision, 2026-12-10).
  await expect(caja.getByText(/Comisión/)).toHaveCount(0);
  await expect(caja.getByText("Registra cada compra")).toBeVisible();
  // Spec 039 FR-030: the receipt photo is optional.
  await expect(
    caja.getByText("Aplicas tu descuento y registras la compra; la foto del recibo es opcional."),
  ).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider welcome");
  // Spec 041 FR-026: on a laptop the button is in sight without scrolling, under the header and
  // before the cards, and the menu marks Validar.
  await caja.setViewportSize({ width: 1233, height: 680 });
  const startButton = caja.getByRole("button", { name: "Empezar a validar" });
  await expect(startButton).toBeInViewport({ ratio: 1 });
  const [startBox, offerBox] = await Promise.all([
    startButton.boundingBox(),
    caja.locator(".provider-offer").boundingBox(),
  ]);
  expect(startBox!.y).toBeLessThan(offerBox!.y);
  await expect(caja.locator('.side-nav a[aria-current="page"]')).toHaveText("Validar");
  await caja.setViewportSize({ width: 375, height: 812 });
  await expect(caja.locator('.bottom-bar a[aria-current="page"]')).toHaveText("Validar");
  await startButton.click();
  await expect(caja).toHaveURL(/\/es\/provider$/);
  await expect(caja.getByRole("heading", { name: "Validar", exact: true, level: 1 })).toBeVisible();
  // Once: the panel opens on Validar from now on.
  await caja.goto("/es/provider");
  await expect(caja.getByRole("heading", { name: "Validar", exact: true, level: 1 })).toBeVisible();

  // Staff see the access as active (spec 027 A2).
  await signInAsStaff(page, "staff-provider");
  await openAdmin(page, `/businesses/${businessId}`);
  const access = page.locator(".access-list li", { hasText: email.toLowerCase() });
  await expect(access.locator(".badge")).toHaveText("Activo");

  // An email with no access, which gets no host workspace either (FR-003). The form's submit sets
  // the mark, so a prefetch of the host sign-in page before the code is entered (the public pages'
  // links) leaves it alone (tasks F5).
  const stranger = await phone(browser);
  const strangerEmail = uniqueEmail("sin-acceso");
  await stranger.goto("/es/provider");
  await expect(stranger).toHaveURL(/\/es\/provider\/sign-in$/);
  // The gate leaves by a full page load (spec 042 FR-008): type once the page has loaded.
  await stranger.waitForLoadState("load");
  await stranger.getByLabel("Tu correo").fill(strangerEmail);
  await stranger.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(stranger).toHaveURL(/\/es\/verify/);
  const prefetch = await stranger.request.get("/es/sign-in", {
    headers: { rsc: "1", "next-router-prefetch": "1" },
  });
  expect(prefetch.headers()["set-cookie"] ?? "").not.toContain("guidesk.provider");
  await waitForSubject(strangerEmail, "Tu código de Guidesk");
  await stranger.getByLabel("Código").fill(await latestCodeFor(strangerEmail));
  await stranger.getByRole("button", { name: "Entrar" }).click();
  await expect(
    stranger.getByRole("heading", { name: "Tu correo no tiene acceso a un comercio" }),
  ).toBeVisible();
  expect(
    querySql(
      `SELECT 1 FROM membership m JOIN "user" u ON u.id = m.user_id WHERE u.email = $1`,
      [strangerEmail.toLowerCase()],
    ),
  ).toEqual([]);
});

test("the QR link, a typed short code, expired and unknown codes, and the lock (T031)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const name = `Fritanga Prueba ${tag}`;
  readyPlace(PROVIDER_PLACE);
  seedBusiness(PROVIDER_PLACE, { name, category: "food", discount: 15, conditionEs: "En el local" });
  const businessId = businessIdOf(name);
  const email = uniqueEmail("caja-validar");
  createAccess(businessId, email, "cashier");

  await signIn(page, uniqueEmail("anfitrion-validar"));
  const guide = await publishGuide(page, { name: "Casa Granada", place: PROVIDER_PLACE });
  const code = liveCodeOf((await addStay(page, guide, 0)).id);
  const other = liveCodeOf((await addStay(page, guide, 4)).id);
  // A code lasts to checkout + 30 (amended 2026-12-27): the ended stay left 31 days ago.
  const endedStay = (await addStay(page, guide, -5, 3)).id;
  runSql(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
    costaRicaDay(-34),
    costaRicaDay(-31),
    endedStay,
  ]);
  const expired = endedCodeOf(endedStay, PROVIDER_PLACE);

  // The guest's QR opens /v/{code} on the cashier's phone camera, signed out. Pages with a code
  // in the URL send no referrer (B-06).
  const caja = await phone(browser);
  const qr = await caja.request.get(`/v/${code}`, { maxRedirects: 0 });
  expect(qr.status()).toBe(307);
  expect(qr.headers()["referrer-policy"]).toBe("no-referrer");
  await caja.goto(`/v/${code}`);
  await signInAsAccess(caja, email);
  await expect(caja).toHaveURL(new RegExp(`/es/provider/validate/${code}\\?v=[0-9a-f-]{36}$`));
  // Spec 039: the code and its purchase are one page.
  await expect(caja.getByText("Código válido")).toBeVisible();
  await expect(caja.locator(".provider-valid")).toContainText("Prueba Granada");
  await expect(caja.locator(".provider-code-stats")).toContainText(/Descuento\s*15\s?%/);
  await expect(caja.getByRole("button", { name: "Registrar compra" })).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider result");
  for (const path of ["", "/redeem"]) {
    const response = await caja.request.get(`/es/provider/validate/${code}${path}`, {
      maxRedirects: 0,
    });
    expect(response.headers()["referrer-policy"], path || "result").toBe("no-referrer");
    // The location, on the page where the purchase is registered only (spec 029 C18).
    expect(response.headers()["permissions-policy"], path || "result").toContain(
      path ? "geolocation=()" : "geolocation=(self)",
    );
  }
  // A reload reads the same validation.
  const url = caja.url();
  await caja.reload();
  await expect(caja.getByText("Código válido")).toBeVisible();
  expect(caja.url()).toBe(url);

  // The 8 symbols after the zone, typed with a space (a future stay: valid from the booking).
  // The first visit to the panel's home shows the welcome once (the QR link went straight to its
  // result), then the code entry.
  await caja.getByRole("link", { name: "Validar otro" }).click();
  await expect(caja).toHaveURL(/\/es\/provider\/welcome$/);
  await caja.getByRole("button", { name: "Empezar a validar" }).click();
  await expect(caja.getByRole("heading", { name: "Validar", exact: true, level: 1 })).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider validate");
  await caja.getByLabel("¿No se puede leer? Escribe el código").fill(`${other.slice(4, 8)} ${other.slice(9)}`);
  await caja.getByRole("button", { name: "Validar", exact: true }).click();
  await expect(caja.getByText("Código válido")).toBeVisible();
  await expect(caja.getByText(other)).toBeVisible();

  await caja.goto("/es/provider");
  await caja.getByLabel("¿No se puede leer? Escribe el código").fill(expired);
  await caja.getByRole("button", { name: "Validar", exact: true }).click();
  await expect(caja.getByText(/Venció el .*: sin descuento/)).toBeVisible();

  // Five codes that don't exist lock the access (the fifth here, the first four through the API).
  for (let i = 0; i < 4; i++) {
    const response = await caja.request.post(
      `/api/v1/provider/businesses/${businessId}/validations`,
      { data: { code: `${PROVIDER_PLACE.zone.prefix}-${randomPart()}-${randomPart()}` } },
    );
    expect(response.status()).toBe(201);
  }
  await caja.goto("/es/provider");
  await caja.getByLabel("¿No se puede leer? Escribe el código").fill(`ZZ-${randomPart()}-${randomPart()}`);
  await caja.getByRole("button", { name: "Validar", exact: true }).click();
  await expect(caja.getByText("No encontramos ese código: sin descuento")).toBeVisible();
  await caja.goto("/es/provider");
  await caja.getByLabel("¿No se puede leer? Escribe el código").fill(code);
  await caja.getByRole("button", { name: "Validar", exact: true }).click();
  await expect(caja.getByText(/Este acceso quedó bloqueado .* a las/)).toBeVisible();
  await expect(caja.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});
