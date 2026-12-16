import { expect, test, type Page } from "@playwright/test";
import { fillCostaRicaAddress } from "../helpers/address";
import { runSql } from "../helpers/db";
import { drawnPhoto } from "../helpers/photo";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Spec 027 US2 to US4 (T027, quickstart 3 to 5): a business with every field, the pin from «Pegar
 * enlace» (the no-key path), the status chips, list-detail at 1280 px and the detail page at
 * 375 px; a photo through the real upload pipeline; an offer and a new version with the host
 * commission at 2,5 % (the passkey asked again after 10 minutes); an access added, changed and
 * removed; then «Mandar aviso» with its reason and date, «Sacar de la red» with the passkey once
 * the last one is older than 10 minutes, and «Volver a activar». The business pages hold the pin
 * picker, so they open with a document load and their own headers (spec 026 research R10).
 * Fictional business and emails only.
 */
const DAY_MONTH = new Intl.DateTimeFormat("es", {
  day: "numeric",
  month: "short",
  timeZone: "America/Costa_Rica",
});

async function changeStatus(page: Page, action: string, reason: string | null, passkey = false) {
  await page.locator(".business-detail").getByRole("button", { name: action }).click();
  const dialog = page.getByRole("dialog");
  if (reason) await dialog.getByLabel("Motivo").fill(reason);
  await dialog.getByRole("button", { name: action }).click();
  if (passkey) await page.getByRole("button", { name: "Usar mi passkey" }).click();
}

/** Moves the staff member's last passkey confirmation 11 minutes back (A-03, US2-9). */
function agePasskey(email: string) {
  runSql(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '11 minutes'
      WHERE user_id = (SELECT id FROM "user" WHERE lower(email) = lower($1))`,
    [email],
  );
}

/** Waits for the document load of a business page and returns its response headers. */
function documentHeaders(page: Page, path: RegExp) {
  return page
    .waitForResponse(
      (response) =>
        path.test(new URL(response.url()).pathname) &&
        response.request().resourceType() === "document",
    )
    .then((response) => response.headers());
}

test("staff create a business, add its photo, offer and accesses, and change its status", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const tag = Date.now().toString(36);
  const name = `Soda La Ceiba ${tag}`;
  const owner = `duena-${tag}@example.com`;
  const email = await signInAsStaff(page, "admin-businesses");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdmin(page, "/businesses");

  // «Nuevo comercio» is a document load: the picker's own Permissions-Policy applies.
  const newHeaders = documentHeaders(page, /^\/es\/admin\/businesses\/new$/);
  await page.getByRole("link", { name: "Nuevo comercio" }).click();
  expect((await newHeaders)["permissions-policy"]).toContain("geolocation=(self)");
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByRole("combobox", { name: "Categoría" }).selectOption("food");
  // Spec 028 FR-007: no zone field; the zone follows the pin.
  await expect(page.getByRole("combobox", { name: "Zona" })).toHaveCount(0);
  await expect(page.locator("#business-zone")).toHaveText("Zona: Sin zona");
  await fillCostaRicaAddress(page, "100 m sur del parque central", "La Fortuna");
  await page.getByLabel("Enlace de Google Maps o Waze, o coordenadas").fill("10.4678, -84.6427");
  await page.getByRole("button", { name: "Pegar enlace" }).click();
  await expect(page.getByText("Pin en 10.467800, -84.642700")).toBeVisible();
  await expect(page.locator("#business-zone")).toHaveText("Zona: La Fortuna");
  await page.getByRole("button", { name: "Agregar horario" }).first().click();
  await page.getByLabel("Lunes, horario 1: abre").fill("08:00");
  await page.getByLabel("Lunes, horario 1: cierra").fill("17:00");
  await page.getByLabel("Instagram", { exact: true }).fill("https://instagram.com/sodalaceiba");
  await page.getByLabel("Recibe reservas por WhatsApp").check();
  await page.getByLabel("Número de WhatsApp").fill("+506 8888 7777");
  await page.getByLabel("Pide la hora").check();
  await page.getByLabel("Pide cuántas personas").check();
  await expectNoViolations(page, "new business form");
  await page.getByRole("button", { name: "Crear comercio" }).click();

  await expect(page).toHaveURL(/\/es\/admin\/businesses\/[0-9a-f-]{36}$/);
  const detail = page.locator(".business-detail");
  await expect(detail.getByRole("heading", { name })).toBeVisible();
  await expect(detail.locator(".business-detail-header")).toContainText("Activo");
  await expect(detail).toContainText("Faltan datos");
  // V1 FD 33 to 35: the offer and the panel's access come first, and the week fits on one line.
  await expect(detail.getByRole("heading", { level: 3 }).first()).toHaveText("Oferta");
  await expect(detail.getByText("Lun 08:00–17:00 · Mar–Dom cerrado")).toBeVisible();
  // Spec 030 R4: this month's confirmed bookings with no purchase (counted in the API tests).
  await expect(detail.locator("[data-bookings-without-purchase]")).toHaveText(
    "Ninguna reserva confirmada sin compra este mes.",
  );
  // Master-detail from 1024 px: the list stays beside the business.
  await expect(page.getByRole("heading", { name: "Comercios y ofertas" })).toBeVisible();
  const list = page.locator(".business-list");
  await expect(list.getByText(name)).toBeVisible();
  await expectNoViolations(page, "business detail at 1280 px");

  // Opening a business from the list is a document load too.
  const openHeaders = documentHeaders(page, /^\/es\/admin\/businesses\/[0-9a-f-]{36}$/);
  await list.getByRole("link", { name: new RegExp(name) }).click();
  expect((await openHeaders)["permissions-policy"]).toContain("geolocation=(self)");
  await expect(detail.getByRole("heading", { name })).toBeVisible();

  await page.getByRole("button", { name: /^Fuera \d+$/ }).click();
  await expect(list.getByText(name)).toHaveCount(0);
  await page.getByRole("button", { name: /^Activos \d+$/ }).click();
  await expect(list.getByText(name)).toBeVisible();

  // A photo through the real pipeline: uploaded, scanned and cleaned (US2, research R11).
  await detail
    .locator(".photo-manager input[type=file]")
    .setInputFiles({ name: "soda.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(page) });
  await expect(detail.locator(".photo-grid img")).toHaveCount(1, { timeout: 240_000 });
  await expect(detail.getByRole("heading", { name: "Fotos (1 de 6)" })).toBeVisible();

  // An offer, then a new version with the host commission at 2,5 % (US3).
  await detail.getByRole("button", { name: "Agregar oferta" }).click();
  await detail.getByLabel("Descuento al huésped").fill("10");
  await detail.getByLabel("Comisión de Guidesk").fill("3");
  await detail.getByLabel("Parte del anfitrión").fill("2");
  await expect(detail.locator("form .offer-pays")).toHaveText(/El comercio paga 5\s?%/);
  await detail.getByLabel("Condición en español").fill("En consumo de comida");
  await detail.getByRole("button", { name: "Guardar oferta" }).click();
  await expect(detail.getByText("Oferta guardada. La versión nueva ya está vigente.")).toBeVisible();
  await expect(detail.locator(".offer-values .offer-pays")).toHaveText(/El comercio paga 5\s?%/);
  await detail.getByRole("button", { name: "Cambiar oferta" }).click();
  await detail.getByLabel("Parte del anfitrión").fill("2,5");
  await expect(detail.locator("form .offer-pays")).toHaveText(/El comercio paga 5,5\s?%/);
  // A commission change asks for the passkey again after 10 minutes (A-03), then saves.
  agePasskey(email);
  await detail.getByRole("button", { name: "Guardar oferta" }).click();
  await page.getByRole("button", { name: "Usar mi passkey" }).click();
  await expect(detail.locator(".offer-values .offer-pays").first()).toHaveText(
    /El comercio paga 5,5\s?%/,
  );
  await expect(detail.getByText("Versiones anteriores (1)")).toBeVisible();
  await expect(detail).not.toContainText("Faltan datos");

  // An access as Dueño, changed to Caja, then removed (US4).
  await detail.getByRole("button", { name: "+ Agregar" }).click();
  await detail.getByLabel("Correo").fill(owner);
  await detail.getByRole("radio", { name: /Dueño/ }).check();
  await detail.getByRole("button", { name: "Agregar acceso" }).click();
  await expect(detail.getByText("Acceso agregado.")).toBeVisible();
  await detail.getByRole("combobox", { name: `Rol de ${owner}` }).selectOption({ label: "Caja" });
  await expect(detail.getByText(`Rol de ${owner} cambiado.`)).toBeVisible();
  await expect(detail.getByRole("combobox", { name: `Rol de ${owner}` })).toHaveValue("cashier");
  await detail.getByRole("button", { name: `Quitar ${owner}` }).click();
  await detail.getByRole("dialog").getByRole("button", { name: "Quitar acceso" }).click();
  await expect(detail.getByText(`Acceso de ${owner} quitado.`)).toBeVisible();
  await expect(detail.locator(".access-list")).not.toContainText(owner);

  // «Mandar aviso»: the reason shows, and the history keeps it with the date (US2-8).
  await changeStatus(page, "Mandar aviso", "Cambió el horario sin avisar");
  await expect(detail.locator(".business-detail-header")).toContainText("Avisado");
  await expect(detail.getByText("Aviso: Cambió el horario sin avisar", { exact: true })).toBeVisible();
  const warned = detail.locator(".history-list li").first();
  await expect(warned).toContainText("Mandó un aviso: Cambió el horario sin avisar");
  await expect(warned).toContainText(DAY_MONTH.format(new Date()));

  // «Sacar de la red» asks for the passkey once the last one is older than 10 minutes (US2-9).
  agePasskey(email);
  await changeStatus(page, "Sacar de la red", "Cerró el local", true);
  await expect(detail.locator(".business-detail-header")).toContainText("Fuera de la red");
  await page.getByRole("button", { name: /^Fuera \d+$/ }).click();
  await expect(list.getByText(name)).toBeVisible();
  await changeStatus(page, "Volver a activar", null);
  await expect(detail.locator(".business-detail-header")).toContainText("Activo");

  // On a phone the detail is its own page, with a way back to the list.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(detail.getByRole("heading", { name })).toBeVisible();
  // Under 1024 px the page header stays and the list body steps aside.
  await expect(page.locator(".list-detail-body")).toBeHidden();
  await expect(detail.getByRole("link", { name: "Todos los comercios" })).toBeVisible();
  await expectNoViolations(page, "business detail at 375 px");
});
