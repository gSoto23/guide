import { expect, test } from "@playwright/test";
import {
  openChat,
  propertyLink,
  publishGuide,
  sendChatMessage,
  signIn,
  uniqueEmail,
} from "../helpers/guest";
import { setPlan, workspaceIdOf } from "../helpers/db";

/**
 * Feature 011 US1 and US2 (quickstart 1 and 2, T019): with the month's AI replies used up, the guest
 * is sent to the host through the booking platform (spec 025 FR-002) and owners see the banner; on
 * Free, a third property and any invitation are refused with a link to Plan and limits. The
 * threshold emails are covered by the worker tests. Fake model; fictional data.
 */
test("quickstart 1 and 2: AI replies, properties, and seats follow the plan", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("plan-us1"));
  const casa = await publishGuide(page);
  setPlan(await workspaceIdOf(page), "free", { aiReplies: 1 });

  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(await propertyLink(page, casa));
  await openChat(guest);
  const replies = guest.getByRole("dialog").locator(".chat-msg-assistant");
  await sendChatMessage(guest, "¿Cómo abro la caja de llaves?");
  await expect(replies.last()).toContainText("Abre la caja de llaves", { timeout: 15_000 });
  await sendChatMessage(guest, "¿Hay parqueo?");
  await expect(replies.last()).toContainText(
    "Por ahora no puedo atender más preguntas. Escríbele a tu anfitrión por los mensajes de la plataforma de tu reserva.",
    { timeout: 15_000 },
  );
  await context.close();

  await page.goto("/es/properties");
  const banner = page.locator(".plan-banner");
  // Since feature 019 the banner goes on to mention top-ups and the return date.
  await expect(banner).toContainText(/Se acabaron las respuestas de IA de este mes/);

  // Free: 2 properties and 1 seat (the owner).
  await publishGuide(page, { name: "Villa Mar" });
  await page.goto("/es/properties");
  await expect(page.getByText("2 de 2 propiedades")).toBeVisible();
  await expect(page.getByText("Llegaste al límite de 2 propiedades de tu plan.")).toBeVisible();
  // Spec 032c: «Equipo» and «Plan» are cards of «Ajustes».
  await page.goto("/es/settings#equipo");
  await expect(page.getByText("1 de 1 asientos en uso")).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(uniqueEmail("plan-us1-agent"));
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(/Ya usaste todos los asientos de tu plan/)).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Plan", exact: true })
      .locator(".bar-row")
      .filter({ hasText: "Asientos" }),
  ).toContainText("1 de 1");
});
