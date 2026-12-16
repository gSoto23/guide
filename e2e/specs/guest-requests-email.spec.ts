import { expect, test } from "@playwright/test";
import { addExtra, enableRequestChannels, stayLinkFor } from "../helpers/extras";
import { addStay, LOCKBOX, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US3 by email (audit B8, FR-013): with only email turned on, a guest in a stay asks for
 * an extra; the request is saved as Pendiente first, then the page goes to the API's mailto: link
 * to the host's address with the prefilled text, and the list can reopen it. The mail app itself
 * is outside the browser, so the link is checked where the page gets it. All data is fictional.
 */
test("requests by email: Pendiente, then the prefilled mailto:", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("requests-email"));
  const guide = await publishGuide(page);
  const stay = await addStay(page, guide, 0, 4);
  await addExtra(page, guide, { name: { es: "Leña para la fogata", en: "Firewood" }, price: 10 });
  await enableRequestChannels(page, guide, { email: true });
  const stayLink = await stayLinkFor(page, guide, stay.id);

  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await guest.goto(`${guest.url()}/extras`);
  await guest.getByRole("link", { name: "Pedir", exact: true }).click();
  const sheet = guest.getByRole("dialog", { name: "Pedir este servicio" });
  await expect(sheet).toBeVisible();
  // Only email is on, so the sheet offers no WhatsApp button.
  await expect(sheet.getByRole("button", { name: "Pedir por WhatsApp" })).toHaveCount(0);
  await sheet.getByLabel("Nota para tu anfitrión (opcional)").fill("Para el sábado en la noche");

  const saved = guest.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/guest/extras/requests") &&
      response.request().method() === "POST",
  );
  await sheet.getByRole("button", { name: "Pedir por correo" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { channel: string; channelUrl: string };
  expect(created.channel).toBe("email");
  const mailto = new URL(created.channelUrl);
  expect(mailto.protocol).toBe("mailto:");
  expect(mailto.pathname).toBe("pedidos@example.com");
  const text = `${mailto.searchParams.get("subject") ?? ""}\n${mailto.searchParams.get("body") ?? ""}`;
  expect(text).toContain("Casa Colibrí");
  expect(text).toContain("Leña para la fogata");
  expect(text).toContain("Para el sábado en la noche");
  expect(text).not.toMatch(new RegExp(`/s/|${LOCKBOX}`));

  // The mail app opens outside the page: the guide stays, lists the request, and can reopen it.
  await expect(guest).toHaveURL(/\/extras\/[0-9a-f-]{36}/);
  const requests = guest.locator("[data-extra-requests]");
  await expect(requests.getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(requests.getByRole("link", { name: "Abrir el correo de nuevo" })).toHaveAttribute(
    "href",
    created.channelUrl,
  );
  await context.close();
});
