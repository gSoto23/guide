import { expect, test } from "@playwright/test";
import { costaRicaDay, enableRequestChannels, HOST_WHATSAPP, stayLinkFor } from "../helpers/extras";
import {
  addStay,
  openChat,
  propertyLink,
  publishGuide,
  sendChatMessage,
  signIn,
  uniqueEmail,
} from "../helpers/guest";
import { CERTIFICATE_DIR, startIcalServer, type IcalServer } from "../helpers/ical-server";

/**
 * Spec 026 US5 (audit B8): the chat's hand-off names where the guest booked. The Independent Test:
 * on a stay link whose stay came from an Airbnb calendar, a question the guide doesn't cover gets
 * «Abrir Airbnb». A stay created in Guidesk gets the host's WhatsApp, the property link keeps the
 * generic text with no button, and the emergency card calls 911 and then the host. Needs the API
 * started with SANDBOX_TEST_ALLOW_HOST and SANDBOX_TEST_CA_FILE (see e2e/helpers/ical-server.ts),
 * like the calendar spec. Fake model; fictional data.
 */
const FEED = "handoff-airbnb";
const PHONE = { width: 390, height: 844 };
const UNANSWERABLE = "¿Venden helados de mango?";
let server: IcalServer;

test.beforeAll(async () => {
  server = await startIcalServer(CERTIFICATE_DIR);
  server.setFeed(FEED, [
    {
      uid: "res-handoff@fixture.test",
      start: costaRicaDay(0),
      end: costaRicaDay(3),
      summary: "Reserved",
    },
  ]);
});

test.afterAll(async () => {
  await server?.close();
});

test("US5: a stay from an Airbnb calendar hands off with «Abrir Airbnb»", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("handoff-airbnb"));
  const guide = await publishGuide(page);
  const feed = await page.request.post(`${guide.base}/calendar-feeds`, {
    data: { url: server.url(FEED), channel: "airbnb" },
  });
  expect(feed.status(), await feed.text()).toBe(201);
  const stays = (await (await page.request.get(`${guide.base}/stays`)).json()) as {
    items: { id: string; source: "ical" | "manual" }[];
  };
  const stay = stays.items.find((item) => item.source === "ical");
  expect(stay, "the stay read from the Airbnb calendar").toBeDefined();
  const link = await stayLinkFor(page, guide, stay!.id);

  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await openChat(guest);
  await sendChatMessage(guest, UNANSWERABLE);
  const reply = guest.getByRole("dialog").locator(".chat-msg-assistant").last();
  await expect(reply).toContainText("Escríbele a tu anfitrión por Airbnb.", { timeout: 15_000 });
  const open = reply.getByRole("link", { name: "Abrir Airbnb" });
  await expect(open).toHaveAttribute("href", "https://www.airbnb.com/guest/messages");
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(reply).toContainText(
    "Tu pregunta le llega a tu anfitrión para que complete la guía.",
  );
  await context.close();
});

test("US5: a stay made in Guidesk hands off to the host's WhatsApp; the property link keeps the generic text", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("handoff-direct"));
  const guide = await publishGuide(page);
  // WhatsApp on, no urgent phone: the urgent phone falls back to the WhatsApp number (FR-024).
  await enableRequestChannels(page, guide, { whatsapp: true });
  const stay = await addStay(page, guide, 0);
  const link = await stayLinkFor(page, guide, stay.id);

  // Scenario 2: the hand-off of a direct stay opens the host's WhatsApp.
  const direct = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const guest = await direct.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await openChat(guest);
  await sendChatMessage(guest, UNANSWERABLE);
  const reply = guest.getByRole("dialog").locator(".chat-msg-assistant").last();
  await expect(reply).toContainText("No encuentro esto en la guía.", { timeout: 15_000 });
  await expect(reply.locator(".chat-handoff")).toBeVisible();
  await expect(reply.getByRole("link", { name: "Escribir por WhatsApp" })).toHaveAttribute(
    "href",
    `https://wa.me/${HOST_WHATSAPP}`,
  );
  await direct.close();

  // Scenario 4: on another device of the stay, an emergency card calls 911, then the host.
  const second = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const device = await second.newPage();
  await device.goto(link);
  await expect(device).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await openChat(device);
  await sendChatMessage(device, "Hay humo en la cocina");
  const card = device.getByRole("dialog").locator(".chat-emergency");
  await expect(card).toBeVisible({ timeout: 15_000 });
  const calls = card.getByRole("link");
  await expect(calls).toHaveCount(2);
  await expect(calls.nth(0)).toHaveText("Llamar al 911");
  await expect(calls.nth(0)).toHaveAttribute("href", "tel:911");
  await expect(calls.nth(1)).toHaveText("Llamar a tu anfitrión");
  await expect(calls.nth(1)).toHaveAttribute("href", `tel:+${HOST_WHATSAPP}`);
  await second.close();

  // Scenario 3: the property link has no stay, so the reply keeps the generic text and no button.
  const visitor = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const anyone = await visitor.newPage();
  await anyone.goto(await propertyLink(page, guide));
  await expect(anyone).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await openChat(anyone);
  await sendChatMessage(anyone, UNANSWERABLE);
  const generic = anyone.getByRole("dialog").locator(".chat-msg-assistant").last();
  await expect(generic).toContainText(
    "Escríbele a tu anfitrión por los mensajes de la plataforma de tu reserva.",
    { timeout: 15_000 },
  );
  await expect(anyone.getByRole("dialog").locator(".chat-handoff")).toHaveCount(0);
  await visitor.close();
});
