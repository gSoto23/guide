import { expect, test } from "@playwright/test";
import { costaRicaDay } from "../helpers/extras";
import { GUIDE_URL, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { CERTIFICATE_DIR, startIcalServer, type IcalServer } from "../helpers/ical-server";

/**
 * Spec 040 Part H (US4 to US6): the house link with Airbnb's confirmation code. Compartir shows the
 * Airbnb booking as ready; the link in the automated message opens its guide with no code form and
 * drops the code from the address; the phone keeps its guide on the plain house link, and the next
 * booking's code takes it over; a code the
 * calendar doesn't have yet says the guide is looking, and a malformed one shows the house. Needs
 * the API started with SANDBOX_TEST_ALLOW_HOST and SANDBOX_TEST_CA_FILE (see
 * e2e/helpers/ical-server.ts), like the calendar spec. Fictional data.
 */
const FEED = "reservation-airbnb";
const CODE = "HM4K7P2Q9X";
const NEXT = "HM8T3W6Y2R";
const PHONE = { width: 390, height: 844 };
let server: IcalServer;

test.beforeAll(async () => {
  server = await startIcalServer(CERTIFICATE_DIR);
  server.setFeed(FEED, [
    {
      uid: "res-reservation@fixture.test",
      start: costaRicaDay(0),
      end: costaRicaDay(3),
      summary: "Reserved",
      description: `Reservation URL: https://www.airbnb.com/hosting/reservations/details/${CODE}`,
    },
    {
      uid: "res-next@fixture.test",
      start: costaRicaDay(3),
      end: costaRicaDay(5),
      summary: "Reserved",
      description: `Reservation URL: https://www.airbnb.com/hosting/reservations/details/${NEXT}`,
    },
  ]);
});

test.afterAll(async () => {
  await server?.close();
});

test("the automated message's link opens the booking's guide (spec 040 US4 to US6)", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("house-reservation"));
  const guide = await publishGuide(page);
  const feed = await page.request.post(`${guide.base}/calendar-feeds`, {
    data: { url: server.url(FEED), channel: "airbnb" },
  });
  expect(feed.status(), await feed.text()).toBe(201);
  const link = await propertyLink(page, guide);

  // FR-H11: the booking is ready; its link and message wait in its «…» menu.
  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const row = page.locator(".stay-row").first();
  await expect(row).toContainText("Lista");
  await expect(row).toContainText("Abre con el código de reserva");
  await expect(row.getByRole("button", { name: /^Copiar enlace de estadía/ })).toHaveCount(0);
  await expect(row.getByRole("button", { name: /^Más acciones del enlace/ })).toBeVisible();

  // FR-H01, FR-H02: the guest taps the link in Airbnb's message, in any case, and gets the guide.
  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const guest = await context.newPage();
  await guest.goto(`${link}?r=${CODE.toLowerCase()}`);
  await expect(guest.locator("details.arrival")).toBeVisible();
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await expect(guest.getByRole("textbox")).toHaveCount(0);
  // FR-H01: the code left the address at once, and going back never returns to it.
  await guest.goBack();
  expect(guest.url().toLowerCase()).not.toContain(CODE.toLowerCase());
  // FR-H05: the phone keeps its guide on the house link.
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await expect(guest.locator("details.arrival")).toBeVisible();
  // FR-H02: the last code the guest opens wins over the session the phone holds, as a personal
  // link would; a code that isn't one leaves it.
  const publicId = link.split("/g/")[1]!;
  const checkIn = async () =>
    (
      (await (
        await guest.request.get(`${GUIDE_URL}/api/v1/guest/session?publicId=${publicId}`)
      ).json()) as { stay?: { checkInDate: string } }
    ).stay?.checkInDate;
  expect(await checkIn()).toBe(costaRicaDay(0));
  await guest.goto(`${link}?r=${NEXT}`);
  await expect(guest.locator("details.arrival")).toBeVisible();
  await expect.poll(checkIn).toBe(costaRicaDay(3));
  await guest.goto(`${link}?r=nope`);
  await expect(guest).toHaveURL(/\/es$/);
  await expect(guest.locator("details.arrival")).toBeVisible();
  expect(await checkIn()).toBe(costaRicaDay(3));
  await context.close();

  // Once a guest opens it, the host sees where, as for any stay link.
  await page.reload();
  await expect(row).toContainText(/Abierto el .+ · 1 dispositivo/);

  // FR-H03: a code the calendar doesn't have yet: the house link says it is looking.
  const other = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const visitor = await other.newPage();
  await visitor.goto(`${link}?r=HM9Z9Z9Z9Z`);
  await expect(visitor.locator("#reservation")).toHaveText("Estamos buscando tu reserva…");
  await expect(visitor).toHaveURL(/\/es$/);
  await expect(visitor.locator("details.arrival")).toHaveCount(0);
  // FR-H02: a malformed one shows the house and Emergencias at once.
  await visitor.goto(`${link}?r=nope`);
  await expect(visitor.locator("[data-house-notice]")).toBeVisible();
  await expect(visitor.locator("#reservation")).toBeHidden();
  await expect(visitor.getByRole("link", { name: "Emergencias" })).toBeVisible();
  await other.close();
});
