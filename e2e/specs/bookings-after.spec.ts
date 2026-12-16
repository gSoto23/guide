import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import { BOOKING_PLACE, bookThroughApi, enableBookings } from "../helpers/bookings";
import { querySql, runSql } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { drawnPhoto } from "../helpers/photo";
import { createAccess, liveCodeOf, signInAsAccess } from "../helpers/provider";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 030 US4 (T050; FR-021 to FR-024): after a confirmed booking's time. «Vinieron: registrar»
 * opens 029's purchase form, the purchase is registered with a photo and the phone's location,
 * and the guest sees «Fuiste»; «No llegaron» asks first and the guest sees «Pasada»; a till
 * validation on the booking's day shows «Reserva aquí: hoy 7:00 p. m.» and its purchase ties the
 * booking. All data is fictional.
 */
const panamaDay = (offset: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: BOOKING_PLACE.timeZone }).format(
    new Date(Date.now() + offset * 24 * 60 * 60 * 1000),
  );

async function phone(browser: Browser, located = false): Promise<Page> {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
    ...(located
      ? {
          geolocation: { ...BOOKING_PLACE.pin, accuracy: 20 },
          permissions: ["geolocation"],
        }
      : {}),
  });
  return context.newPage();
}

const statusOf = (id: string) =>
  querySql<{ status: string }>(`SELECT status FROM booking WHERE id = $1`, [id])[0]?.status;

/** Fills and sends 029's purchase form on the page it is open on. */
async function registerHere(caja: Page, total: string): Promise<void> {
  await caja.getByLabel("Monto total, antes del descuento").fill(total);
  await caja
    .locator('input[type="file"]')
    .setInputFiles({ name: "factura.jpg", mimeType: "image/jpeg", buffer: await drawnPhoto(caja) });
  await caja.getByRole("button", { name: "Registrar compra" }).click();
  await expect(caja.getByRole("heading", { name: "Compra registrada", level: 1 })).toBeVisible();
}

test("after the time: they came, or they did not (spec 030 US4)", async ({ page, browser }) => {
  test.setTimeout(360_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Después ${tag}`;
  readyPlace(BOOKING_PLACE);
  seedBusiness(BOOKING_PLACE, {
    name: soda,
    category: "food",
    discount: 10,
    conditionEs: "En el local",
  });
  const businessId = enableBookings(soda);
  const cajaEmail = uniqueEmail("caja-despues");
  createAccess(businessId, cajaEmail, "cashier");

  // A house without extras, a guest with the stay link and three bookings for tomorrow.
  await signIn(page, uniqueEmail("bookings-after"));
  const guide = await publishGuide(page, { name: `Casa Después ${tag}`, place: BOOKING_PLACE });
  const stay = await addStay(page, guide, 0, 4);
  const code = liveCodeOf(stay.id);
  const guest = await phone(browser);
  await guest.goto(await stayLink(page, guide, stay.id));
  await expect(guest).toHaveURL(/\/es$/);
  const tomorrow = panamaDay(1);
  const came = await bookThroughApi(guest, businessId, tomorrow, "18:00");
  const missed = await bookThroughApi(guest, businessId, tomorrow, "18:30");
  const atTheTill = await bookThroughApi(guest, businessId, tomorrow, "19:00");

  // The Caja confirms them on a phone that shares its location.
  const caja = await phone(browser, true);
  await caja.goto(came.linkPath);
  await signInAsAccess(caja, cajaEmail);
  const detail = caja.locator(".booking-detail");
  // The sign-in lands on the booking the link named.
  await expect(caja).toHaveURL(new RegExp(`/es/provider/bookings/${came.id}$`));
  for (const booking of [came, missed, atTheTill]) {
    if (booking !== came) await caja.goto(`/es/provider/bookings/${booking.id}`);
    await detail.getByRole("button", { name: "Confirmar" }).click();
    await expect(detail.getByText("Confirmada", { exact: true })).toBeVisible();
  }

  // Time passes: two of them were yesterday, the third is today (the system moves deadlines).
  runSql(
    `UPDATE booking SET local_date = $2::date, answer_by = now() - interval '3 hours',
       over_at = now() - interval '2 hours' WHERE id = ANY($1::uuid[])`,
    [[came.id, missed.id], panamaDay(-1)],
  );
  runSql(`UPDATE booking SET local_date = $2::date WHERE id = $1`, [atTheTill.id, panamaDay(0)]);

  // «Pasadas sin compra» lists the two past ones.
  await caja.goto("/es/provider/bookings");
  const past = caja.locator("section[aria-labelledby='bookings-past']");
  await expect(past.getByRole("listitem")).toHaveCount(2);
  await expect(past.getByRole("listitem").first()).toContainText(
    "Confirmada, sin compra registrada",
  );

  // «Vinieron: registrar» opens the purchase form; once registered, the booking came.
  await caja.goto(`/es/provider/bookings/${came.id}`);
  await expect(detail.getByRole("button", { name: "No llegaron" })).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "a past booking");
  await detail.getByRole("button", { name: "Vinieron: registrar" }).click();
  await expect(caja).toHaveURL(new RegExp(`/es/provider/validate/${code}/purchase\\?v=`));
  await registerHere(caja, "15000");
  expect(statusOf(came.id)).toBe("came");

  // «No llegaron» asks first, with the app's dialog (spec 032c FR-026).
  await caja.goto(`/es/provider/bookings/${missed.id}`);
  await detail.getByRole("button", { name: "No llegaron" }).click();
  const ask = caja.getByRole("dialog", { name: /¿Marcar que no llegaron\?/ });
  await ask.getByRole("button", { name: "No llegaron" }).click();
  await expect(detail.getByRole("button")).toHaveCount(0);
  await expect(detail.getByText("No llegaron", { exact: true })).toBeVisible();
  expect(statusOf(missed.id)).toBe("no_show");
  await caja.goto("/es/provider/bookings");
  await expect(past.getByText("No hay reservas pasadas sin compra")).toBeVisible();

  // At the till on the booking's day, the result shows the booking and the purchase ties it.
  await caja.goto(`/es/provider/validate/${code}`);
  await expect(caja.getByText(/Reserva aquí: hoy 7:00/)).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "a validation with a booking");
  await caja.getByRole("link", { name: "Registrar la compra" }).click();
  await registerHere(caja, "9000");
  expect(statusOf(atTheTill.id)).toBe("came");
  await caja.context().close();

  // The guest sees «Fuiste» twice and «Pasada» in Benefits › «Mis reservas».
  await guest
    .getByRole("navigation", { name: "Secciones de la guía" })
    .getByRole("link", { name: "Beneficios" })
    .click();
  const mine = guest.locator("[data-my-bookings]");
  await expect(mine.locator("li.booking")).toHaveCount(3);
  await expect(mine.locator("li.booking", { hasText: "18:00 ·" })).toContainText("Fuiste");
  await expect(mine.locator("li.booking", { hasText: "18:30 ·" })).toContainText("Pasada");
  await expect(mine.locator("li.booking", { hasText: "19:00 ·" })).toContainText("Fuiste");
  await expect(mine.getByRole("button")).toHaveCount(0);
  await expectNoViolationsAtBothSizes(guest, "past bookings");
  await guest.context().close();
});
