import { expect, test, type Browser } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink, type BenefitsPlace } from "../helpers/benefits";
import { bookingsOf } from "../helpers/bookings";
import { querySql, runSql, workspaceIdOf } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 031b T032 (FR-003, FR-005): a demo stay's Benefits pages. In a country no other spec uses, a
 * demo workspace's house sees the demo soda and not the real one beside it; the demo soda takes
 * bookings, so its page and its booking page show «Reservar por WhatsApp» turned off with the Demo
 * note, and nothing is booked. A real house there sees the real soda only. All data is fictional.
 */
const DEMO_PLACE: BenefitsPlace = {
  country: "EC",
  timeZone: "Pacific/Galapagos",
  pin: { latitude: -0.7432, longitude: -90.3134 },
  zone: { slug: "prueba-e2e-galapagos", name: "Prueba Galápagos", prefix: "EGL" },
};
const NOTE = "Demo: las reservas por WhatsApp están desactivadas para este comercio.";

async function guestPage(browser: Browser) {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
  });
  return context.newPage();
}

test("a demo stay sees the demo network, with WhatsApp bookings turned off (spec 031b T032)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const demoSoda = `Soda Demo ${tag}`;
  const realSoda = `Soda Real ${tag}`;
  readyPlace(DEMO_PLACE);
  seedBusiness(DEMO_PLACE, {
    name: demoSoda,
    category: "food",
    discount: 10,
    conditionEs: "En consumo en el local",
    demo: true,
  });
  seedBusiness(
    DEMO_PLACE,
    { name: realSoda, category: "food", discount: 15, conditionEs: "En todo el menú" },
    500,
  );
  // A demo business takes bookings with no WhatsApp number (migration 0063).
  runSql(`UPDATE business SET booking_enabled = true WHERE name = $1`, [demoSoda]);
  const demoId = querySql<{ id: string }>(`SELECT id FROM business WHERE name = $1`, [
    demoSoda,
  ])[0]!.id;

  // As the demo command does: the workspace is a demo one before its house exists.
  await signIn(page, uniqueEmail("demo-network"));
  runSql(`UPDATE workspace SET demo = true WHERE id = $1`, [await workspaceIdOf(page)]);
  const guide = await publishGuide(page, { name: `Casa Demo ${tag}`, place: DEMO_PLACE });
  const stay = await addStay(page, guide, 0, 4);
  const link = await stayLink(page, guide, stay.id);

  const guest = await guestPage(browser);
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await guest
    .getByRole("navigation", { name: "Secciones de la guía" })
    .getByRole("link", { name: "Beneficios" })
    .click();
  const demoLink = guest.getByRole("link", { name: new RegExp(demoSoda) });
  await expect(demoLink).toBeVisible();
  await expect(guest.getByRole("link", { name: new RegExp(realSoda) })).toHaveCount(0);
  await expectNoViolationsAtBothSizes(guest, "demo Benefits list");

  await demoLink.click();
  await expect(guest.getByRole("heading", { name: demoSoda, level: 1 })).toBeVisible();
  const businessPage = guest.url();
  expect(businessPage).toContain(`/benefits/${demoId}`);
  const button = guest.getByRole("button", { name: "Reservar por WhatsApp" });
  await expect(button).toBeDisabled();
  await expect(button).toHaveAccessibleDescription(NOTE);
  await expect(guest.getByRole("link", { name: "Reservar por WhatsApp" })).toHaveCount(0);
  await expectNoViolationsAtBothSizes(guest, "demo business page");

  // The booking page says the same and has no form.
  await guest.goto(`${businessPage}/book`);
  await expect(guest.getByRole("button", { name: "Reservar por WhatsApp" })).toBeDisabled();
  await expect(guest.getByText(NOTE)).toBeVisible();
  await expect(guest.getByRole("button", { name: "Abrir WhatsApp" })).toHaveCount(0);
  await expect(guest.getByLabel("Fecha")).toHaveCount(0);
  await expectNoViolationsAtBothSizes(guest, "demo booking page");
  expect(bookingsOf(demoId)).toEqual([]);
  await guest.context().close();

  // A real house in the same place sees the real soda only.
  const realContext = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const realHost = await realContext.newPage();
  await signIn(realHost, uniqueEmail("demo-network-real"));
  const real = await publishGuide(realHost, { name: `Casa Real ${tag}`, place: DEMO_PLACE });
  const realStay = await addStay(realHost, real, 0, 4);
  const realGuest = await guestPage(browser);
  await realGuest.goto(await stayLink(realHost, real, realStay.id));
  await expect(realGuest).toHaveURL(/\/es$/);
  await realGuest
    .getByRole("navigation", { name: "Secciones de la guía" })
    .getByRole("link", { name: "Beneficios" })
    .click();
  await expect(realGuest.getByRole("link", { name: new RegExp(realSoda) })).toBeVisible();
  await expect(realGuest.getByRole("link", { name: new RegExp(demoSoda) })).toHaveCount(0);
  await realGuest.context().close();
  await realContext.close();
});
