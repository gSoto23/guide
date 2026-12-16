import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink } from "../helpers/benefits";
import { BOOKING_PLACE, bookThroughApi, enableBookings } from "../helpers/bookings";
import { querySql } from "../helpers/db";
import {
  addExtra,
  costaRicaDay,
  enableRequestChannels,
  requestByWhatsApp,
} from "../helpers/extras";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { createAccess, signInAsAccess } from "../helpers/provider";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 030 US3 (T046, T047): the guest sees the business's answers and answers back with the stay
 * link. In a house with extras the bookings join the host's requests under «Mis pedidos y
 * reservas», newest first; the guest accepts a proposed time and cancels a pending booking; the
 * property link lists nothing; a house without extras shows «Mis reservas» in Benefits (R5). All
 * data is fictional.
 */
async function phone(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
  });
  return context.newPage();
}

const bookingOf = (id: string) =>
  querySql<{ status: string; local_time: string | null; reason: string | null }>(
    `SELECT status, to_char(local_time, 'HH24:MI') AS local_time, reason FROM booking WHERE id = $1`,
    [id],
  )[0];

test("the guest's bookings: statuses, answers and where they are listed (spec 030 US3)", async ({
  page,
  browser,
}) => {
  test.setTimeout(360_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Respuestas ${tag}`;
  readyPlace(BOOKING_PLACE);
  seedBusiness(BOOKING_PLACE, {
    name: soda,
    category: "food",
    discount: 10,
    conditionEs: "En el local",
  });
  const businessId = enableBookings(soda);
  const cajaEmail = uniqueEmail("caja-respuestas");
  createAccess(businessId, cajaEmail, "cashier");
  const tomorrow = costaRicaDay(1);

  // A house with an extra: a host request first, then three bookings for tomorrow.
  await signIn(page, uniqueEmail("bookings-status"));
  const guide = await publishGuide(page, { name: `Casa Respuestas ${tag}`, place: BOOKING_PLACE });
  await enableRequestChannels(page, guide, { whatsapp: true });
  await addExtra(page, guide, { name: { es: "Traslado al aeropuerto" }, price: 40 });
  const stay = await addStay(page, guide, 0, 4);
  const guest = await phone(browser);
  await guest.goto(await stayLink(page, guide, stay.id));
  await expect(guest).toHaveURL(/\/es$/);
  await guest.getByRole("link", { name: "Servicios extra" }).click();
  await guest.getByRole("link", { name: "Traslado al aeropuerto" }).click();
  await requestByWhatsApp(guest);
  const toConfirm = await bookThroughApi(guest, businessId, tomorrow, "19:00");
  const toPropose = await bookThroughApi(guest, businessId, tomorrow, "18:00");
  const toCancel = await bookThroughApi(guest, businessId, tomorrow, "18:30");

  // The business confirms one and proposes 20:00 for another.
  const caja = await phone(browser);
  await caja.goto(toConfirm.linkPath);
  await signInAsAccess(caja, cajaEmail);
  const detail = caja.locator(".booking-detail");
  await detail.getByRole("button", { name: "Confirmar" }).click();
  await expect(detail.getByText("Confirmada", { exact: true })).toBeVisible();
  await caja.goto(`/es/provider/bookings/${toPropose.id}`);
  await detail.getByRole("button", { name: "Proponer otra hora" }).click();
  const proposeSheet = caja.getByRole("dialog", { name: "Proponer otra hora" });
  await proposeSheet.getByLabel("Hora").fill("20:00");
  await proposeSheet.getByRole("button", { name: "Proponer" }).click();
  await expect(proposeSheet).toBeHidden();
  expect(bookingOf(toPropose.id)?.status).toBe("proposed");

  // «Mis pedidos y reservas»: the bookings, newest first, then the earlier request.
  await guest.goto(guest.url().replace(/\/extras\/.*$/, "/extras"));
  const list = guest.locator("[data-extra-requests]");
  await expect(list.getByRole("heading", { name: "Mis pedidos y reservas", level: 2 })).toBeVisible();
  const cards = list.locator("li.request");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toContainText("Pendiente");
  await expect(cards.nth(1)).toContainText("Propuesta: 20:00");
  await expect(cards.nth(2)).toContainText("Confirmada");
  await expect(cards.nth(3)).toContainText("Traslado al aeropuerto");
  await expect(cards.nth(0)).toContainText(soda);
  await expect(cards.nth(0)).toContainText("18:30 · 2 personas");
  await expectNoViolationsAtBothSizes(guest, "requests and bookings");

  // «Aceptar 20:00»: the booking is confirmed at the proposed time.
  const proposed = list.locator("li.booking", { hasText: "Propuesta: 20:00" });
  await expect(proposed.getByRole("button", { name: "No me sirve" })).toBeVisible();
  await proposed.getByRole("button", { name: "Aceptar 20:00" }).click();
  await expect(cards.nth(1)).toContainText("Confirmada");
  await expect(cards.nth(1)).toContainText("20:00 · 2 personas");
  expect(bookingOf(toPropose.id)).toEqual({ status: "confirmed", local_time: "20:00", reason: null });

  // «Cancelar reserva» asks first; «No, mantenerla» keeps it, «Sí, cancelar» cancels it.
  const pending = cards.nth(0);
  await pending.getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(pending.getByText("¿Cancelar esta reserva? El comercio la verá cancelada.")).toBeVisible();
  await expect(pending.getByRole("button", { name: "Sí, cancelar" })).toBeFocused();
  await expectNoViolationsAtBothSizes(guest, "cancel question");
  await pending.getByRole("button", { name: "No, mantenerla" }).click();
  await expect(pending.getByRole("button", { name: "Cancelar reserva" })).toBeFocused();
  expect(bookingOf(toCancel.id)?.status).toBe("pending");
  await pending.getByRole("button", { name: "Cancelar reserva" }).click();
  await pending.getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(pending).toContainText("Cancelada");
  await expect(pending).toContainText("La cancelaste.");
  await expect(pending.getByRole("button")).toHaveCount(0);
  expect(bookingOf(toCancel.id)).toMatchObject({ status: "cancelled", reason: "guest" });

  // The business sees it cancelled.
  await caja.goto(`/es/provider/bookings/${toCancel.id}`);
  await expect(detail.getByText("Cancelada", { exact: true })).toBeVisible();
  await caja.context().close();

  // The property link lists nothing.
  const visitor = await phone(browser);
  await visitor.goto(await propertyLink(page, guide));
  await visitor.getByRole("link", { name: "Servicios extra" }).click();
  await expect(visitor.getByRole("heading", { name: "Servicios extra", level: 1 })).toBeVisible();
  await expect(visitor.locator("[data-extra-requests]")).toBeHidden();
  await expect(visitor.locator("li.booking")).toHaveCount(0);
  await visitor.context().close();
  await guest.context().close();

  // A house without extras: «Mis reservas» in Benefits, and no Extras tab.
  const plain = await publishGuide(page, { name: `Casa Sin Extras ${tag}`, place: BOOKING_PLACE });
  const plainStay = await addStay(page, plain, 0, 4);
  const second = await phone(browser);
  await second.goto(await stayLink(page, plain, plainStay.id));
  await expect(second).toHaveURL(/\/es$/);
  await bookThroughApi(second, businessId, tomorrow, "19:45");
  const tabs = second.getByRole("navigation", { name: "Secciones de la guía" });
  await expect(tabs.getByRole("link", { name: "Extras" })).toHaveCount(0);
  await tabs.getByRole("link", { name: "Beneficios" }).click();
  const mine = second.locator("[data-my-bookings]");
  await expect(mine.getByRole("heading", { name: "Mis reservas", level: 2 })).toBeVisible();
  await expect(mine.locator("li.booking")).toHaveCount(1);
  await expect(mine.locator("li.booking")).toContainText("Pendiente");
  await expect(mine.getByRole("button", { name: "Cancelar reserva" })).toBeVisible();
  await expectNoViolationsAtBothSizes(second, "my bookings in Benefits");
  // The booking form says where its bookings are listed (FR-009).
  await second.getByRole("link", { name: new RegExp(soda) }).click();
  await second.getByRole("link", { name: "Reservar por WhatsApp" }).click();
  await expect(
    second.getByRole("dialog").getByText("Tus reservas: Beneficios › Mis reservas"),
  ).toBeVisible();
  await second.context().close();
});
