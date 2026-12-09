import { expect, test } from "@playwright/test";
import {
  openChat,
  propertyLink,
  publishGuide,
  sendChatMessage,
  signIn,
  uniqueEmail,
} from "../helpers/guest";

/**
 * Feature 007 US1 (quickstart scenarios 1 and 2, T015) as spec 025 left it: there are no levels per
 * topic any more (FR-001), so with no setting to change a guest gets answers from the guide the
 * same way for arrival and for Wi-Fi (spec 025 US1 scenario 4). Fake model; fictional data.
 */
test("quickstart 1: every topic answers the same way", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("settings-us1"));
  const guide = await publishGuide(page);

  const link = await propertyLink(page, guide);
  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(link);
  await openChat(guest);
  const dialog = guest.getByRole("dialog");
  await sendChatMessage(guest, "¿Cómo abro la caja de llaves?");
  await expect(dialog.locator(".chat-msg-assistant").last()).toContainText("Abre la caja de llaves", {
    timeout: 15_000,
  });
  await sendChatMessage(guest, "¿Cuál es la red del wifi?");
  await expect(dialog.locator(".chat-msg-assistant").last()).toContainText("Red: CasaColibri", {
    timeout: 15_000,
  });
  await context.close();
});
