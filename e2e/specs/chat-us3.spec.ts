import { expect, test } from "@playwright/test";
import { openChat, guestLink, publishGuide, sendChatMessage, signIn, uniqueEmail } from "../helpers/guest";
import { waitForSubject } from "../helpers/mailpit";

/**
 * Feature 005 US3 (quickstart scenario 3, T029), after spec 025 removed drafts and host replies in
 * the chat (FR-001, FR-004): a question the guide doesn't cover gets a reply that sends the guest
 * to the host through the booking platform's messages, never a promise that the host replies in
 * the guide; the team gets an email, and the chat shows only the guest's and the assistant's
 * messages (spec 025 US1 scenario 1). Fake model; fictional data.
 */
test("quickstart 3: questions the guide doesn't cover go to the host's booking platform", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("chat-us3");
  await signIn(page, email);
  const guide = await publishGuide(page);
  const link = await guestLink(page, guide);

  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(link);
  await openChat(guest);
  await sendChatMessage(guest, "¿Venden helados de mango?");
  const dialog = guest.getByRole("dialog");
  const handOff = dialog.locator(".chat-msg-assistant").last();
  await expect(handOff).toContainText(
    // Spec 040 FR-H05: the chat has a stay session; a stay made in Guidesk names no platform.
    "No encuentro esto en la guía. Escríbele a tu anfitrión.",
    { timeout: 15_000 },
  );
  await expect(handOff).not.toContainText("responderá aquí");
  await waitForSubject(email, "Un huésped de Casa Colibrí te necesita");

  // Nobody writes into the guest's chat any more: after a reload it holds the two messages only.
  await guest.reload();
  await openChat(guest);
  const messages = guest.getByRole("dialog").locator(".chat-msg");
  await expect(messages).toHaveCount(2);
  await expect(messages.nth(0)).toHaveClass(/chat-msg-guest/);
  await expect(messages.nth(1)).toHaveClass(/chat-msg-assistant/);
  await context.close();
});
