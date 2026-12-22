import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import { BOOKING_PLACE, bookThroughApi, enableBookings } from "../helpers/bookings";
import { querySql, runSql } from "../helpers/db";
import { costaRicaDay } from "../helpers/extras";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { businessIdOf, createAccess, signInAsAccess } from "../helpers/provider";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 030 US2 (T034): the business answers in its panel. A soda in «Prueba Boquete» gets four
 * bookings through the guest API. A signed-out Caja opens the WhatsApp link, signs in, lands on
 * the booking and confirms; then proposes another time through the sheet and declines a third. An
 * access of another business reads «not found». A booking whose time passed reads «Sin confirmar»
 * once the worker's tick moves it. All data is fictional.
 */
async function phone(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
  });
  return context.newPage();
}

const statusOf = (id: string) =>
  querySql<{ status: string }>(`SELECT status FROM booking WHERE id = $1`, [id])[0]?.status;

test("the business answers its bookings in the panel (spec 030 T034)", async ({
  page,
  browser,
}) => {
  test.setTimeout(360_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Panel ${tag}`;
  const other = `Soda Vecina ${tag}`;
  readyPlace(BOOKING_PLACE);
  seedBusiness(BOOKING_PLACE, { name: soda, category: "food", discount: 10, conditionEs: "En el local" });
  seedBusiness(BOOKING_PLACE, { name: other, category: "food", discount: 5, conditionEs: "En el local" });
  const businessId = enableBookings(soda);
  const cajaEmail = uniqueEmail("caja-reservas");
  createAccess(businessId, cajaEmail, "cashier");
  const otherEmail = uniqueEmail("caja-vecina");
  createAccess(businessIdOf(other), otherEmail, "cashier");

  // Four bookings for tomorrow, from a guest with the stay link.
  await signIn(page, uniqueEmail("bookings-panel"));
  const guide = await publishGuide(page, { name: `Casa Panel ${tag}`, place: BOOKING_PLACE });
  const stay = await addStay(page, guide, 0, 4);
  const guest = await phone(browser);
  await guest.goto(await stayLink(page, guide, stay.id));
  await expect(guest).toHaveURL(/\/es$/);
  const tomorrow = costaRicaDay(1);
  const toConfirm = await bookThroughApi(guest, businessId, tomorrow, "19:00");
  const toPropose = await bookThroughApi(guest, businessId, tomorrow, "18:00");
  const toDecline = await bookThroughApi(guest, businessId, tomorrow, "18:30");
  const toLapse = await bookThroughApi(guest, businessId, tomorrow, "19:30");
  await guest.context().close();

  // A signed-out phone opens the link: no Referer, sign-in, then the booking itself.
  const caja = await phone(browser);
  const redirect = await caja.request.get(toConfirm.linkPath, { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers()["referrer-policy"]).toBe("no-referrer");
  expect(redirect.headers()["location"]).toMatch(/\/es\/provider\/bookings\/link\/[A-Za-z0-9_-]{43}$/);
  await caja.goto(toConfirm.linkPath);
  await signInAsAccess(caja, cajaEmail);
  await expect(caja).toHaveURL(new RegExp(`/es/provider/bookings/${toConfirm.id}$`));
  const booking = caja.locator(".booking-detail");
  // Spec 039 FR-105: the 24-hour clock, «19:00».
  await expect(booking.getByRole("heading", { level: 1 })).toHaveText(/ · 19:00$/);
  await expect(booking.getByText("2 personas")).toBeVisible();
  await expect(booking.getByText("Sin el nombre del huésped")).toBeVisible();
  await expect(booking.locator(".provider-result-code")).toHaveText(/^EBQ-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  await expect(booking.getByText(/^Vale hasta /)).toBeVisible();
  await expect(caja.getByText("4 reservas por responder").first()).toBeAttached();
  await expectNoViolationsAtBothSizes(caja, "provider booking");
  await booking.getByRole("button", { name: "Confirmar" }).click();
  await expect(booking.getByRole("status")).toHaveText("El huésped ve tu respuesta en su guía.");
  await expect(booking.getByText("Confirmada", { exact: true })).toBeVisible();
  await expect(booking.getByRole("button", { name: "Confirmar" })).toHaveCount(0);
  expect(statusOf(toConfirm.id)).toBe("confirmed");
  await expect(caja.getByText("3 reservas por responder").first()).toBeAttached();

  // The list, then «Proponer otra hora» through the sheet.
  await caja.goto("/es/provider/bookings");
  await expect(caja.getByRole("heading", { name: "Reservas", level: 1 })).toBeVisible();
  await expect(caja.getByRole("heading", { name: "Por responder 3", level: 2 })).toBeVisible();
  await expectNoViolationsAtBothSizes(caja, "provider bookings list");
  await caja.locator(`a[href$="/provider/bookings/${toPropose.id}"]`).click();
  await expect(caja).toHaveURL(new RegExp(`/es/provider/bookings/${toPropose.id}$`));
  await booking.getByRole("button", { name: "Proponer otra hora" }).click();
  const sheet = caja.getByRole("dialog", { name: "Proponer otra hora" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByLabel("Fecha")).toHaveValue(tomorrow);
  await expectNoViolationsAtBothSizes(caja, "propose sheet");
  // The next day, so the pill carries the day too: «Propuesta: 24 dic · 20:00».
  await sheet.getByLabel("Fecha").fill(costaRicaDay(2));
  await sheet.getByLabel("Hora").fill("20:00");
  await sheet.getByRole("button", { name: "Proponer" }).click();
  await expect(sheet).toBeHidden();
  await expect(booking.getByText(/^Propuesta: .+ · 20:00$/)).toBeVisible();
  expect(statusOf(toPropose.id)).toBe("proposed");

  // «No hay espacio».
  await caja.goto(`/es/provider/bookings/${toDecline.id}`);
  await booking.getByRole("button", { name: "No hay espacio" }).click();
  await expect(booking.getByRole("status")).toHaveText("El huésped ve tu respuesta en su guía.");
  await expect(booking.locator(".badge")).toHaveText("No hay espacio");
  expect(statusOf(toDecline.id)).toBe("declined");

  // On a desktop the list stays beside the booking.
  await caja.setViewportSize({ width: 1280, height: 900 });
  await expect(caja.getByRole("heading", { name: "Por responder 1", level: 2 })).toBeVisible();
  await expect(booking).toBeVisible();
  // Spec 041 FR-027: with none open, the right side is the panel's card, and the pills of the
  // rows read on one line at laptop widths.
  await caja.goto("/es/provider/bookings");
  const pick = caja.locator(".provider-bookings-detail .booking-pick");
  for (const width of [1024, 1233, 1440]) {
    await caja.setViewportSize({ width, height: 680 });
    await expect(pick).toHaveText("Elige una reserva de la lista.");
    await expect(pick).toHaveClass(/\bcard\b/);
    const proposed = caja.locator(".booking-row .badge", { hasText: /^Propuesta: / });
    await expect(proposed).toHaveCount(1);
    const { lines, sizes } = await proposed.evaluate((pill) => {
      const range = document.createRange();
      range.selectNodeContents(pill);
      const column = pill.closest(".provider-list-text")!.getBoundingClientRect().width;
      return {
        lines: new Set([...range.getClientRects()].map((line) => Math.round(line.top))).size,
        sizes: `pill ${Math.round(range.getBoundingClientRect().width)} px in ${Math.round(
          column,
        )} px`,
      };
    });
    expect(lines, `pill lines at ${width} px (${sizes})`).toBe(1);
  }
  await caja.setViewportSize({ width: 375, height: 812 });

  // An access of another business: the same «not found» as a bad link (in the page, beside
  // Next.js's route announcer).
  const neighbour = await phone(browser);
  await neighbour.goto(toLapse.linkPath);
  await signInAsAccess(neighbour, otherEmail);
  await expect(neighbour.getByRole("main").getByRole("alert")).toHaveText(
    "No encontramos esta reserva.",
  );
  await neighbour.goto(`/es/provider/bookings/${toLapse.id}`);
  await expect(neighbour.getByRole("main").getByRole("alert")).toHaveText(
    "No encontramos esta reserva.",
  );
  await expect(neighbour.getByRole("link", { name: /Reservas/ })).toHaveCount(0);
  await neighbour.context().close();

  // Nobody answered in time: «Sin confirmar» at once, and the worker's tick records it.
  runSql(
    `UPDATE booking SET answer_by = now() - interval '1 minute', over_at = now() - interval '1 minute'
     WHERE id = $1`,
    [toLapse.id],
  );
  await caja.goto(`/es/provider/bookings/${toLapse.id}`);
  await expect(booking.getByText("Sin confirmar", { exact: true })).toBeVisible();
  await expect(booking.getByRole("button", { name: "Confirmar" })).toHaveCount(0);
  await expect.poll(() => statusOf(toLapse.id), { timeout: 90_000, intervals: [5_000] }).toBe(
    "unconfirmed",
  );
  await caja.reload();
  await expect(booking.getByText("Sin confirmar", { exact: true })).toBeVisible();
  await caja.goto("/es/provider/bookings");
  await expect(caja.getByRole("heading", { name: "Por responder", exact: true, level: 2 })).toBeVisible();
  await expect(caja.getByText("No hay reservas por responder.")).toBeVisible();
  await caja.context().close();
});
