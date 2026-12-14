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
 * Feature 005 US6 (quickstart scenario 6, T041): the owner sees why the assistant answered a guest
 * on its own: the decision, the topic, the kind of reply, and the guide section it came from; never
 * the model, tokens, or cost. Spec 025 removed the conversation pages; since spec 032b the owner
 * asks the same question in the test chat beside the guide preview and sees the reply and the
 * block it came from. Fake model; fictional data.
 */
test("quickstart 6: why this reply", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("chat-us6"));
  const guide = await publishGuide(page);
  const link = await propertyLink(page, guide);

  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(link);
  await openChat(guest);
  await sendChatMessage(guest, "¿Cómo abro la caja de llaves?");
  await expect(guest.getByRole("dialog").locator(".chat-msg-assistant").last()).toContainText(
    "Abre la caja de llaves",
    { timeout: 15_000 },
  );
  await context.close();

  // Spec 032b: the owner asks the same question in the test chat beside the preview.
  await page.goto(`/es/properties/${guide.propertyId}/guide/preview`);
  await page.getByRole("button", { name: "Probar el chat" }).click();
  const chat = page.getByRole("dialog");
  await chat.getByLabel("Escribe una pregunta de prueba").fill("¿Cómo abro la caja de llaves?");
  await chat.getByRole("button", { name: "Enviar" }).click();
  await expect(chat.locator(".bubble-answer").last()).toContainText("Abre la caja de llaves", {
    timeout: 20_000,
  });
  await expect(chat.getByText("Bloque: Bienvenida y check-in")).toBeVisible();
  const text = (await page.locator("main").textContent()) ?? "";
  expect(text).not.toMatch(/claude|token|costo|cost|\$/i);
});
