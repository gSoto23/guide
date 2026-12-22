import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  GUIDE_URL,
  openChat,
  guestLink,
  propertyLink,
  publishGuide,
  sendChatMessage,
  signIn,
  uniqueEmail,
} from "../helpers/guest";

/**
 * Messages one device may send per 10 minutes. Mirrors `CHAT_DEVICE_LIMIT` in
 * apps/api/src/chat/guest-chat.service.ts (20 in feature 005, 25 since feature 019 FR-004).
 */
const CHAT_DEVICE_LIMIT = 25;

/**
 * Feature 005 US5 (quickstart scenario 5, T038): a device that sends more than `CHAT_DEVICE_LIMIT`
 * messages in 10 minutes is paused with a message that points to the booking platform. Daily AI
 * budgets are set by Guidesk, so they are covered by the worker tests rather than here. Fictional
 * data.
 */
test("quickstart 5: device limit", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("chat-us5"));
  const guide = await publishGuide(page);
  const publicId = (await propertyLink(page, guide)).split("/g/")[1]!;
  // Spec 040 FR-H05: only a stay session posts to the chat.
  const link = await guestLink(page, guide);

  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(link);
  await openChat(guest);
  await sendChatMessage(guest, "Hola");
  // The same device (same chat cookie) uses up the rest of its allowance.
  for (let i = 1; i < CHAT_DEVICE_LIMIT; i += 1) {
    const response = await guest.request.post(`${GUIDE_URL}/api/v1/guest/chat/messages`, {
      data: { publicId, text: `Pregunta ${i}`, language: "es", clientId: randomUUID() },
    });
    expect(response.status()).toBe(202);
  }
  const dialog = guest.getByRole("dialog");
  await dialog.getByLabel("Tu mensaje").fill("¿Una más?");
  await dialog.getByRole("button", { name: "Enviar" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Enviaste muchos mensajes");
  await expect(dialog.getByRole("alert")).toContainText("plataforma de tu reserva");
  await context.close();
});
