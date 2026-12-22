import { expect, test } from "@playwright/test";
import {
  openChat,
  guestLink,
  publishGuide,
  sendChatMessage,
  signIn,
  uniqueEmail,
} from "../helpers/guest";
import { setPlans, workspaceIdOf } from "../helpers/db";

/**
 * Feature 011 US1 and US2 (quickstart 1 and 2, T019), with plans per property (spec 034a): with the
 * month's AI replies used up, the guest is sent to the host through the booking platform (spec 025
 * FR-002) and owners see the banner; a third Free house is refused with a link to the plan, and
 * invitations have no seat limit. The threshold emails are covered by the worker tests. Fake
 * model; fictional data.
 */
test("quickstart 1 and 2: AI replies and the Free houses follow the plans", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signIn(page, uniqueEmail("plan-us1"));
  const casa = await publishGuide(page);
  setPlans(await workspaceIdOf(page), { aiReplies: 1 });

  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(await guestLink(page, casa));
  await openChat(guest);
  const replies = guest.getByRole("dialog").locator(".chat-msg-assistant");
  await sendChatMessage(guest, "¿Cómo abro la caja de llaves?");
  await expect(replies.last()).toContainText("Abre la caja de llaves", { timeout: 15_000 });
  await sendChatMessage(guest, "¿Hay parqueo?");
  await expect(replies.last()).toContainText(
    "Por ahora no puedo atender más preguntas. Escríbele a tu anfitrión.",
    { timeout: 15_000 },
  );
  await context.close();

  await page.goto("/es/properties");
  const banner = page.locator(".plan-banner");
  // Since feature 019 the banner goes on to mention top-ups and the return date.
  await expect(banner).toContainText(/Se acabaron las respuestas de IA de este mes/);

  // At most 2 Free houses, and no plan for extra houses: the list says so.
  await publishGuide(page, { name: "Villa Mar" });
  await page.goto("/es/properties");
  await expect(page.getByText("Propiedades Free: 2 de 2")).toBeVisible();
  await expect(page.getByText(/Ya tienes 2 propiedades Free, el máximo por cuenta/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Agregar propiedad" })).toHaveCount(0);
  const summary = page.locator(".plan-summary-card");
  await expect(summary).toContainText("USD 0 al mes");
  await expect(summary).toContainText("2 Free");
  // Spec 036a: «Equipo» and «Plan» are pages of «Ajustes». No seat limit (spec 034a FR-005).
  await page.goto("/es/settings#equipo");
  await page.getByRole("button", { name: "Invitar", exact: true }).click();
  await page.getByLabel("Correo", { exact: true }).fill(uniqueEmail("plan-us1-agent"));
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(/^Invitación enviada a /)).toBeVisible();
  await page.goto("/es/settings/plan");
  const plan = page.getByRole("region", { name: "Plan", exact: true });
  // Spec 039: both Free houses are listed, and the price list says the Free limit.
  await expect(plan.locator(".plan-house")).toHaveCount(2);
  // FR-111: a Free house's replies are for all time, never «USD 0 al mes».
  await expect(plan.locator(".plan-house").first()).toContainText("50 respuestas en total · USD");
  await expect(plan.locator(".plan-houses")).not.toContainText("al mes");
  await expect(plan.getByRole("region", { name: "Total al mes" })).toContainText("2 casas.");
  await expect(plan.getByRole("region", { name: "Precio al mes, por casa" })).toContainText(
    "Hasta 2 casas por cuenta",
  );
});
