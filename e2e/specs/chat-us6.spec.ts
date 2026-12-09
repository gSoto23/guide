import { expect, test } from "@playwright/test";
import { openChat, propertyLink, publishGuide, sendChatMessage, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 005 US6 (quickstart scenario 6, T041): the owner sees why the assistant answered a guest
 * on its own: the decision, the topic, the kind of reply, and the guide section it came from; never
 * the model, tokens, or cost. Spec 025 removed the conversation pages, so the owner asks the same
 * question in "Test the assistant" on the settings screen (FR-009). Fake model; fictional data.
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

  // The only published property is the one tested.
  await page.goto("/es/settings/assistant");
  const panel = page.locator("section.card", { hasText: "Probar el asistente" });
  await expect(panel.getByLabel("Propiedad")).toHaveValue(guide.propertyId);
  await panel.getByLabel("Pregunta").fill("¿Cómo abro la caja de llaves?");
  await panel.getByRole("button", { name: "Probar" }).click();
  await expect(panel.getByText("Resultado: Se enviaría al huésped")).toBeVisible({
    timeout: 20_000,
  });
  await expect(panel.getByText("Tema: Llegada y acceso")).toBeVisible();
  await expect(panel.getByText("Tipo de respuesta: De la guía")).toBeVisible();
  await expect(panel.getByText("Fuentes: Llegada y acceso")).toBeVisible();
  const text = (await page.locator("main").textContent()) ?? "";
  expect(text).not.toMatch(/claude|token|costo|cost|\$/i);
});
