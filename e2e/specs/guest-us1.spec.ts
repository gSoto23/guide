import { expect, test } from "@playwright/test";
import { addMember } from "../helpers/benefits";
import {
  GUIDE_URL,
  guestLink,
  LOCKBOX,
  publishGuide,
  signIn,
  uniqueEmail,
  WIFI_PASSWORD,
} from "../helpers/guest";
import { expectFitsEverywhere } from "../helpers/layout";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Feature 004 US1 (quickstart scenario 1, T023; spec 040 Part H): the owner shares the automated
 * message, the house link and its QR code; a guest whose phone is in English opens the house link
 * and gets the house and Emergencias, then their stay's link and the whole guide, with codes
 * behind «Show code», the public Wi-Fi password and the benefit disclosure; they switch to Spanish
 * and keep that choice. After unpublishing, the link shows the unavailable page. All data is
 * fictional.
 */
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("quickstart 1: property link and QR", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("guest-us1"));
  const guide = await publishGuide(page, { publicWifi: true });

  await page.goto(`/es/properties/${guide.propertyId}/share`);
  await expect(page.getByRole("heading", { name: "Compartir", level: 1 })).toBeVisible();
  // Spec 040 FR-H11: the automated message first, then the house's link and its QR in
  // view, then the bookings.
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Mensaje automático",
    "Enlace de la casa",
    "Reservas",
  ]);
  const qr = page.getByRole("img", { name: "Código QR de la guía de Casa Colibrí" });
  await expect(qr).toBeVisible();
  await expect
    .poll(() => qr.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  const link = (await page.locator(".share-url code").textContent()) ?? "";
  expect(link).toMatch(new RegExp(`^${escapeRegExp(GUIDE_URL)}/g/[a-z2-7]{26}$`));
  // FR-023: «Descargar QR» opens PNG and SVG.
  await page.getByRole("button", { name: "Descargar QR" }).click();
  for (const [name, type] of [
    ["Descargar PNG", "image/png"],
    ["Descargar SVG", "image/svg+xml"],
  ] as const) {
    const file = page.getByRole("menuitem", { name });
    await expect(file).toBeVisible();
    const response = await page.request.get((await file.getAttribute("href")) ?? "");
    expect(response.headers()["content-type"]).toContain(type);
  }
  await page.keyboard.press("Escape");
  // FR-H11: Airbnb's message ends the house link in the code detail the host swaps for Airbnb's,
  // in the guest's language, with four steps.
  const message = page.locator(".share-message");
  await expect(message).toContainText(`${link}?r=Código de confirmación`);
  await page.getByRole("button", { name: "Inglés", exact: true }).click();
  await expect(message).toHaveAttribute("lang", "en");
  await expect(message).toContainText(`${link}?r=Confirmation code`);
  const steps = page.locator("ol.share-steps > li");
  await expect(steps).toHaveCount(4);
  await expect(steps.nth(2)).toHaveText(/^Borra «Confirmation code» al final del enlace/);
  // Booking.com and Vrbo carry no code: their guests get their personal link.
  for (const platform of ["Booking.com", "Vrbo"]) {
    await page.getByRole("button", { name: platform, exact: true }).click();
    await expect(steps).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Usa el enlace personal de cada reserva", level: 3 }),
    ).toBeVisible();
  }
  await expect(page.getByText(`autoriza el dominio ${new URL(link).host}`)).toBeHidden();
  await page.getByRole("button", { name: "Booking.com", exact: true }).click();
  await expect(page.getByText(`autoriza el dominio ${new URL(link).host}`)).toBeVisible();
  await page.getByRole("button", { name: "Airbnb", exact: true }).click();
  // FR-023: a new link is in the «…» menu and asks first; saying no keeps this one.
  await page.getByRole("button", { name: "Más acciones del enlace de la casa" }).click();
  await page.getByRole("menuitem", { name: "Crear un enlace nuevo" }).click();
  const confirm = page.getByRole("dialog");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancelar" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.locator(".share-url code")).toHaveText(link);
  // On the narrowest phone no button of a card leaves it.
  await expect(page.locator(".share .card")).toHaveCount(3);
  const viewport = page.viewportSize()!;
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: viewport.height });
    const outside = await page.locator(".share .card").evaluateAll((cards) =>
      cards.flatMap((card) => {
        const edge = card.getBoundingClientRect().right;
        // A segmented control scrolls inside its own track, so the track is what counts.
        return [...card.querySelectorAll(".button:not(.segmented > *), .segmented, .share-message")]
          .filter((part) => part.getBoundingClientRect().right > edge - 4)
          .map((part) => part.textContent);
      }),
    );
    expect(outside, `outside their card at ${width} px`).toEqual([]);
  }
  await page.setViewportSize(viewport);
  const share = `/properties/${guide.propertyId}/share`;
  await expectFitsEverywhere(page, share, page.locator(".share-message"), {
    allowLong: [link, `${link}?r=`],
  });

  // FR-027: an invitado gets the house's link and the message, with no stays and no new link.
  const agentEmail = uniqueEmail("guest-us1-invitado");
  const agentContext = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const agent = await agentContext.newPage();
  await signIn(agent, agentEmail);
  addMember(guide.workspaceId, agentEmail, "agent");
  await agent.goto(`/es${share}`);
  await expect(agent.getByRole("heading", { level: 2 })).toHaveText([
    "Mensaje automático",
    "Enlace de la casa",
  ]);
  await expect(agent.getByRole("button", { name: "Copiar enlace", exact: true })).toBeVisible();
  await expect(
    agent.getByRole("button", { name: "Más acciones del enlace de la casa" }),
  ).toHaveCount(0);
  await agentContext.close();

  const guestContext = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
  const guest = await guestContext.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/en$/);
  await expect(guest.getByRole("heading", { name: "Casa Colibrí", level: 1 })).toBeVisible();
  // Spec 040 FR-H05: the house link alone shows the house and Emergencias.
  await expect(guest.getByText("Open the link your host sent you")).toBeVisible();
  await expect(guest.getByRole("link", { name: "Welcome and check-in" })).toHaveCount(0);
  // The stay's link opens the whole guide; after it, so does the house link on this phone.
  await guest.goto(await guestLink(page, guide));
  await expect(guest).toHaveURL(/\/en$/);
  await guest.getByRole("link", { name: "Welcome and check-in" }).click();
  // The Spanish item shows untranslated next to the English one: both wait behind «Show code».
  await expect(guest.getByRole("button", { name: "Show code" }).first()).toBeVisible();
  expect(await guest.content()).not.toContain(LOCKBOX);
  await guest.goto(link);
  // Spec 026: the Wi-Fi tile opens the Wi-Fi block.
  await guest.locator(".tiles").getByRole("link", { name: "Wi-Fi" }).click();
  await expect(guest.getByText(WIFI_PASSWORD).first()).toBeVisible();
  await expect(guest.getByText("Not translated yet.").first()).toBeVisible();
  await guest.goto(link);
  await guest.getByRole("link", { name: "Local recommendations" }).click();
  await expect(guest.getByText("Your host may receive a commission or other benefit from this business.")).toBeVisible();

  await guest.getByRole("button", { name: /^Language: EN, English/ }).click();
  await guest.getByRole("link", { name: "Español" }).click();
  await expect(guest).toHaveURL(/\/es\/[0-9a-f-]{36}$/);
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await expect(guest.getByRole("link", { name: "Bienvenida y check-in" })).toBeVisible();

  const unpublished = await page.request.post(`${guide.base}/guide/unpublish`, { data: {} });
  expect(unpublished.ok()).toBe(true);
  // Locally there is no CDN: the next request reaches the origin.
  await guest.goto(`${link}/es`);
  await expect(guest.getByRole("heading", { name: "This guide isn't available" }).or(guest.getByRole("heading", { name: "Esta guía no está disponible" }))).toBeVisible();
  await guestContext.close();

  // FR-027: without a published guide there is nothing to share, only the way to the guide.
  await page.goto(`/es${share}`);
  await expect(page.getByText(/^Publica la guía para compartirla/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir a la guía" })).toHaveAttribute(
    "href",
    `/es/properties/${guide.propertyId}/guide`,
  );
  await expect(page.locator(".share .card")).toHaveCount(1);
});
