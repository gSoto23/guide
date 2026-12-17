import { expect, test } from "@playwright/test";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import {
  addExtra,
  costaRicaDay,
  enableRequestChannels,
  openRequestSheet,
  requestByWhatsApp,
  stayLinkFor,
} from "../helpers/extras";

/**
 * Feature 008 US2 (quickstart 2, T016), with spec 026's channels: with the stay link, the guest
 * requests the pickup (Pendiente) and the pre-approved bike (Aprobado) by WhatsApp, sees a rule
 * explained, and cancels; on the property link, «Pedir» isn't offered. Fictional data.
 */
test("quickstart 2: guests request extras", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("extras-us2"));
  const guide = await publishGuide(page);
  await enableRequestChannels(page, guide, { whatsapp: true });
  const stay = await addStay(page, guide, 0, 4);
  const pickup = await addExtra(page, guide, {
    name: { es: "Recogida en el aeropuerto", en: "Airport pickup" },
    price: 85,
    leadTimeHours: 24,
    needsDate: true,
    needsTime: true,
  });
  await addExtra(page, guide, {
    name: { es: "Alquiler de bicicleta", en: "Bike rental" },
    price: 15,
    needsDate: true,
    preApproved: true,
  });
  const stayLink = await stayLinkFor(page, guide, stay.id);

  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await guest.getByRole("link", { name: "Servicios extra" }).click();
  await expect(guest.getByRole("heading", { name: "Servicios extra", level: 1 })).toBeVisible();
  await expect(guest.getByText("Ofrecido por tu anfitrión").first()).toBeVisible();
  await expect(guest.getByText("El pago se coordina directo con tu anfitrión.")).toBeVisible();

  await guest.getByRole("link", { name: "Recogida en el aeropuerto" }).click();
  await expect(guest.getByRole("heading", { name: "Recogida en el aeropuerto", level: 1 })).toBeVisible();
  // Today is too soon for 24 hours of notice: the rule is explained and nothing is stored.
  const sheet = await openRequestSheet(guest, { date: costaRicaDay(0), time: "08:00" });
  await expect(sheet.getByText("No incluyas teléfonos, correos ni documentos.")).toBeVisible();
  await sheet.getByRole("button", { name: "Pedir por WhatsApp" }).click();
  await expect(sheet.getByText(/^Hace falta más anticipación/)).toBeVisible();
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  const text = await requestByWhatsApp(guest, {
    date: costaRicaDay(2),
    time: "14:30",
    note: "Llegamos en el vuelo de la tarde",
  });
  expect(text).toContain("Recogida en el aeropuerto");
  expect(text).toContain("14:30");
  expect(text).toContain("Llegamos en el vuelo de la tarde");
  const requests = guest.locator("[data-extra-requests]");
  await expect(requests.getByText("Pendiente", { exact: true })).toBeVisible();

  await guest.getByRole("link", { name: "Extras", exact: true }).first().click();
  // Spec 036b FR-028 (G-15): a tap anywhere on the card opens the extra.
  await guest
    .locator(".extra", { hasText: "Alquiler de bicicleta" })
    .click({ position: { x: 8, y: 8 } });
  await expect(guest.getByRole("heading", { level: 1, name: "Alquiler de bicicleta" })).toBeVisible();
  await expect(guest.locator(".bar-page")).toHaveText("Alquiler de bicicleta");
  await requestByWhatsApp(guest, { date: costaRicaDay(1) });
  await expect(requests.getByText("Aprobado", { exact: true })).toBeVisible();

  // The guest cancels the waiting pickup.
  await guest.goto(guest.url().replace(/\/extras\/.*$/, `/extras/${pickup.id}`));
  await expect(requests.getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(requests.getByRole("link", { name: "Abrir WhatsApp de nuevo" })).toBeVisible();
  // The two actions never touch: 12 px between them, side by side or one under the other.
  const size = guest.viewportSize()!;
  for (const width of [320, 1440]) {
    await guest.setViewportSize({ width, height: size.height });
    const [again, cancel] = await Promise.all([
      requests.getByRole("link", { name: "Abrir WhatsApp de nuevo" }).first().boundingBox(),
      requests.getByRole("button", { name: "Cancelar solicitud" }).first().boundingBox(),
    ]);
    const gap = Math.max(
      cancel!.x - (again!.x + again!.width),
      cancel!.y - (again!.y + again!.height),
    );
    expect(gap, `the two actions at ${width} px`).toBeGreaterThanOrEqual(11.5);
  }
  await guest.setViewportSize(size);
  await requests.getByRole("button", { name: "Cancelar solicitud" }).first().click();
  await expect(guest.getByText("Cancelaste la solicitud.")).toBeVisible();
  await context.close();

  // On the property link there is no stay session: no «Pedir», a note instead.
  const visitorContext = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const visitor = await visitorContext.newPage();
  await visitor.goto(await propertyLink(page, guide));
  await visitor.getByRole("link", { name: "Servicios extra" }).click();
  await expect(visitor.getByText("Podrás pedirlos durante tu estadía.")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Pedir", exact: true })).toHaveCount(0);
  await visitor.getByRole("link", { name: "Recogida en el aeropuerto" }).click();
  await expect(visitor.getByText(/^Para pedirlo, abre la guía desde el enlace de tu estadía/)).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Pedir", exact: true })).toBeHidden();
  await visitorContext.close();
});
