import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import {
  BOOKING_PLACE,
  bookingsOf,
  BUSINESS_WHATSAPP,
  enableBookings,
  openWhatsApp,
  postBookingForm,
} from "../helpers/bookings";
import { costaRicaDay } from "../helpers/extras";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { runSql } from "../helpers/db";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 030 US1 (T022): a guest with the stay link books at a network business through WhatsApp. A
 * house in «Prueba Boquete» with a soda that takes bookings: with the script, «Reservar por
 * WhatsApp» opens the sheet, the booking is saved as pending and wa.me opens with the message;
 * without it, the booking page posts the form and ends at the same kind of address; the property
 * link sees the stay-link note, and a direct post saves nothing. All data is fictional.
 */
const CODE = /^EBQ-[0-9A-Z]{4}-[0-9A-Z]{4}$/;
const tabs = (guest: Page) => guest.getByRole("navigation", { name: "Secciones de la guía" });

async function guestPage(browser: Browser) {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
  });
  return context.newPage();
}

/** «sábado, 12 de diciembre de 2026», as the message writes a day. */
const fullDay = (date: string) =>
  new Intl.DateTimeFormat("es-CR", { dateStyle: "full", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );

/** The checks every booking message passes: the business's number, the code, the link, no guest. */
function expectMessage(target: URL, house: string, code: string): string {
  expect(target.pathname).toBe(`/${BUSINESS_WHATSAPP}`);
  const text = target.searchParams.get("text") ?? "";
  expect(text).toContain(`Código: ${code}`);
  expect(text).toMatch(/Para confirmar o responder: https?:\/\/[^\s]+\/r\/[A-Za-z0-9_-]+/);
  // No guide link, no house, no guest (SC-003).
  expect(text).not.toContain("/g/");
  expect(text).not.toContain(house);
  return text;
}

test("booking through WhatsApp with the stay link, with and without the script (spec 030 T022)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Reservas ${tag}`;
  const house = `Casa Reservas ${tag}`;
  readyPlace(BOOKING_PLACE);
  seedBusiness(BOOKING_PLACE, {
    name: soda,
    category: "food",
    discount: 10,
    conditionEs: "En consumo en el local",
  });
  const businessId = enableBookings(soda);

  await signIn(page, uniqueEmail("bookings-guest"));
  const guide = await publishGuide(page, { name: house, place: BOOKING_PLACE });
  const stay = await addStay(page, guide, 0, 4);
  const link = await stayLink(page, guide, stay.id);
  const shared = await propertyLink(page, guide);
  const tomorrow = costaRicaDay(1);
  const later = costaRicaDay(2);

  // The stay link, with the script: G5's button opens the sheet, which keeps focus and gives it back.
  const guest = await guestPage(browser);
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await tabs(guest).getByRole("link", { name: "Beneficios" }).click();
  const code =
    (await guest.locator("section.benefit-card .benefit-code [translate=no]").textContent()) ?? "";
  expect(code).toMatch(CODE);
  await guest.getByRole("link", { name: new RegExp(soda) }).click();
  await expect(guest.getByRole("heading", { name: soda, level: 1 })).toBeVisible();
  const businessPage = guest.url();
  expect(businessPage).toContain(`/benefits/${businessId}`);
  await expect(guest.getByText("Se reserva mientras tu código vale")).toBeVisible();
  await expect(guest.getByText("Las reservas se hacen desde el enlace")).toBeHidden();
  const book = guest.getByRole("link", { name: "Reservar por WhatsApp" });
  await book.click();
  const sheet = guest.getByRole("dialog", { name: `Reservar en ${soda}` });
  await expect(sheet).toBeVisible();
  // Spec 040 FR-A01: the sheet opens with its title focused, not its ✕.
  await expect(sheet.getByRole("heading", { name: `Reservar en ${soda}` })).toBeFocused();
  await expect(sheet.getByText(/^Hasta el .+, mientras tu código vale$/)).toBeVisible();
  await expectNoViolationsAtBothSizes(guest, "booking sheet");
  await guest.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(book).toBeFocused();

  // The booking: tomorrow at 19:30 for three, with a note.
  await book.click();
  await sheet.getByLabel("Fecha").selectOption(tomorrow);
  await sheet.getByLabel("Hora").selectOption("19:30");
  await sheet.getByRole("button", { name: "Una persona más" }).click();
  await expect(sheet.getByLabel("Personas")).toHaveValue("3");
  await sheet.getByLabel("Nota para el comercio (opcional)").fill("Mesa cerca de la ventana");
  await expect(sheet.getByText("El comercio verá tu número de WhatsApp.")).toBeVisible();
  const first = await openWhatsApp(guest, () =>
    sheet.getByRole("button", { name: "Abrir WhatsApp" }).click(),
  );
  const message = expectMessage(first, house, code);
  expect(message).toContain(`Hola, ${soda}. Quiero reservar con Guidesk Benefits.`);
  expect(message).toContain(`Fecha: ${fullDay(tomorrow)}`);
  expect(message).toContain("Hora: 19:30");
  expect(message).toContain("Personas: 3");
  expect(message).toContain("Nota: Mesa cerca de la ventana");
  expect(bookingsOf(businessId)).toEqual([
    {
      status: "pending",
      local_date: tomorrow,
      local_time: "19:30",
      party_size: 3,
      note: "Mesa cerca de la ventana",
    },
  ]);

  // The booking page, checked by axe in a page that runs scripts.
  await guest.goto(`${businessPage}/book`);
  await expect(guest.getByRole("heading", { name: `Reservar en ${soda}`, level: 1 })).toBeVisible();
  await expect(guest.locator(".benefit-code [translate=no]")).toHaveText(code);
  await expectNoViolationsAtBothSizes(guest, "booking page");

  // Without the script: the same stay's cookie, the booking page's form, the API's redirect.
  const plain = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
    javaScriptEnabled: false,
    storageState: await guest.context().storageState(),
  });
  await guest.context().close();
  const noScript = await plain.newPage();
  await noScript.goto(`${businessPage}/book`);
  await noScript.getByLabel("Fecha").selectOption(later);
  await noScript.getByLabel("Hora").selectOption("20:00");
  await noScript.getByLabel("Personas").fill("2");
  const second = await postBookingForm(noScript, () =>
    noScript.getByRole("button", { name: "Abrir WhatsApp" }).click(),
  );
  expect(second.origin).toBe("https://wa.me");
  const plainMessage = expectMessage(second, house, code);
  expect(plainMessage).toContain(`Fecha: ${fullDay(later)}`);
  expect(plainMessage).toContain("Hora: 20:00");
  expect(plainMessage).toContain("Personas: 2");
  expect(plainMessage).not.toContain("Nota:");
  expect(bookingsOf(businessId).map((row) => [row.local_date, row.local_time])).toEqual([
    [tomorrow, "19:30"],
    [later, "20:00"],
  ]);
  // The cached page lists days past the code; such a day comes back to the page with its text.
  // A code now lasts to checkout + 30 (amended 2026-12-27): the stay moves back so its code ends in
  // 8 days, inside the 14 days the cached form lists, and its Benefits still work.
  runSql(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
    costaRicaDay(-26),
    costaRicaDay(-22),
    stay.id,
  ]);
  await noScript.goto(`${businessPage}/book`);
  await noScript.getByLabel("Fecha").selectOption(costaRicaDay(10));
  await noScript.getByRole("button", { name: "Abrir WhatsApp" }).click();
  await expect(noScript).toHaveURL(/\/book\?error=date_outside_code&until=\d{4}-\d{2}-\d{2}$/);
  await expect(noScript.getByRole("alert")).toHaveText(
    /^Elige una fecha hasta el .+, mientras tu código vale\.$/,
  );
  expect(bookingsOf(businessId)).toHaveLength(2);
  await plain.close();

  // Spec 040 FR-H09: the house link alone has no Benefits, and a direct post saves nothing.
  const visitor = await guestPage(browser);
  await visitor.goto(shared);
  await expect(visitor).toHaveURL(/\/es$/);
  await expect(tabs(visitor).getByRole("link", { name: "Beneficios" })).toHaveCount(0);
  await visitor.goto(businessPage);
  await expect(visitor).toHaveURL(/\/es$/);
  const origin = new URL(visitor.url()).origin;
  const publicId = new URL(visitor.url()).pathname.split("/")[2];
  const posted = await visitor.request.post(`${origin}/api/v1/guest/bookings?lang=es`, {
    headers: { origin },
    data: { publicId, businessId, date: later, time: "21:00", party: 2 },
  });
  expect([401, 403]).toContain(posted.status());
  expect(((await posted.json()) as { code: string }).code).toMatch(/^(no_session|not_stay_link)$/);
  expect(bookingsOf(businessId)).toHaveLength(2);
  await visitor.context().close();
});
