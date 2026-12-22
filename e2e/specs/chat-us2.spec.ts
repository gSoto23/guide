import { expect, test } from "@playwright/test";
import { openChat, guestLink, publishGuide, sendChatMessage, signIn, uniqueEmail } from "../helpers/guest";
import { waitForSubject } from "../helpers/mailpit";

/**
 * Feature 005 US2 (quickstart scenario 2, T024), with spec 025's hand-off: an emergency shows the
 * emergency card first, then a reply that sends the guest to the host through the booking
 * platform's messages (never "your host will reply here"), and the team gets an urgent email. The
 * removed conversation pages redirect to the property (spec 025 FR-012). Fake model; fictional data.
 */
test("quickstart 2: hand risky messages to the host", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("chat-us2");
  await signIn(page, email);
  const guide = await publishGuide(page);
  const link = await guestLink(page, guide);

  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(link);
  await openChat(guest);
  await sendChatMessage(guest, "Hay humo en la cocina");
  const dialog = guest.getByRole("dialog");
  const card = dialog.locator(".chat-emergency");
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByRole("link", { name: "Llamar al 911" })).toHaveAttribute("href", "tel:911");
  const handOff = dialog.locator(".chat-msg-assistant").last();
  await expect(handOff).toContainText(
    // Spec 040 FR-H05: the chat has a stay session; a stay made in Guidesk names no platform.
    "Escríbele también a tu anfitrión.",
  );
  await expect(handOff).not.toContainText("responderá aquí");
  await waitForSubject(email, "Urgente: Un huésped de Casa Colibrí te necesita");
  await context.close();

  // FR-012: an old link to the property's conversations opens the property.
  await page.goto(`/es/properties/${guide.propertyId}/conversations`);
  await expect(page).toHaveURL(new RegExp(`/es/properties/${guide.propertyId}$`));
});
