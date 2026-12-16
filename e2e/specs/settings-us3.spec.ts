import { expect, test } from "@playwright/test";
import {
  assistantSettings,
  openChat,
  propertyLink,
  publishGuide,
  sendChatMessage,
  setAssistantSettings,
  signIn,
  uniqueEmail,
} from "../helpers/guest";

/**
 * Feature 007 US3 (quickstart scenario 4, T026) as spec 025 left it (FR-001): one chosen contact
 * shows in «Contactos y avisos», which no longer has silent hours; a question the guide doesn't
 * cover gets the booking-platform hand-off with no line about when the host usually answers (spec
 * 025 US1 scenario 5); an emergency still shows the card first. Fake model; fictional data.
 */
test("quickstart 4: contacts", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("settings-us3"));
  const guide = await publishGuide(page);
  const owner = (await assistantSettings(page, guide)).members.find((m) => m.role === "owner")!;
  await setAssistantSettings(page, guide, {
    contacts: { mode: "selected", memberIds: [owner.id] },
  });

  await page.goto("/es/settings/contacts");
  await expect(page.getByRole("combobox", { name: "A quién avisar" })).toHaveValue("selected");
  await page.getByRole("button", { name: "Elegir personas A quién avisar" }).click();
  await expect(page.getByRole("checkbox", { name: owner.name })).toBeChecked();
  await expect(page.getByLabel("Activar horas de silencio")).toHaveCount(0);

  const link = await propertyLink(page, guide);
  const context = await browser.newContext({ locale: "es-CR", viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(link);
  await openChat(guest);
  const dialog = guest.getByRole("dialog");
  await sendChatMessage(guest, "¿Venden helados de mango?");
  const handOff = dialog.locator(".chat-msg-assistant").last();
  await expect(handOff).toContainText("plataforma de tu reserva", { timeout: 15_000 });
  await expect(handOff).not.toContainText("suele responder");
  await sendChatMessage(guest, "Hay humo en la cocina");
  await expect(dialog.locator(".chat-emergency")).toBeVisible({ timeout: 15_000 });
  await context.close();
});
