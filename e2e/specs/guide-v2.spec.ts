import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US1 and US6 (T028, T079, quickstart 5–7 and 10): the guide home with the check-in card, Wi-Fi and «Cómo
 * llegar». The property link shows placeholders and no code in the HTML; the stay link shows the
 * card code; Copiar copies the address; with no Maps key there is no frame and no console error;
 * on a 390 × 844 phone the card, Wi-Fi and address start within two screens. All data is fictional.
 */
const CARD_CODE = "731904";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHONE = { width: 390, height: 844 };

test("guide v2: check-in card, Wi-Fi and «Cómo llegar»", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("guide-v2"));
  const guide = await publishGuide(page);
  const house = (await (await page.request.get(`${guide.base}/house`)).json()) as {
    version: string;
  };
  const saved = await page.request.put(`${guide.base}/house`, {
    data: {
      version: house.version,
      checkInTime: "15:00",
      checkoutTime: "11:00",
      wifi: { network: "CasaColibri" },
      accessMethod: "keybox",
      lockboxCode: CARD_CODE,
      checkInNote: "La caja está junto al portón verde.",
      address: {
        country: "CR",
        districtCode: "50205",
        line1: "Calle Ficticia 123",
        unit: null,
        city: null,
        region: null,
        postalCode: null,
      },
      pin: { latitude: 9.8807, longitude: -85.5263 },
      healthCenter: null,
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  await addStay(page, guide, 0);

  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const link = (await page.locator(".share-url code").first().textContent()) ?? "";
  await page.getByRole("button", { name: "Copiar enlace de estadía" }).first().click();
  const stayLink = (await page.locator(".stay-row .share-url code").first().textContent()) ?? "";

  // The property link: placeholders, no code anywhere in the page.
  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const guest = await context.newPage();
  const errors: string[] = [];
  guest.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  // FR-001: the zone under the name, from the house's distrito.
  await expect(guest.locator("hgroup .zone")).toHaveText("Sámara, Nicoya");
  // UI plan G8: outside a stay the home says blocks and the chat work the same.
  const outOfStay = guest.getByText("Los bloques y el chat se ven igual que durante la estadía.");
  await expect(outOfStay).toBeVisible();
  const card = guest.getByRole("region", { name: "Instrucciones de check-in" });
  await expect(card).toContainText("Entrada desde las 15:00");
  await expect(card).toContainText("Acceso: caja de llaves");
  await expect(card).toContainText("La caja está junto al portón verde.");
  await expect(card.getByText("El código se ve con tu enlace de estadía.")).toBeVisible();
  expect(await guest.content()).not.toContain(CARD_CODE);
  await expect(guest.locator("#wifi-title")).toBeVisible();
  await expect(guest.getByText("CasaColibri").first()).toBeVisible();
  const address = guest.locator("#address");
  await expect(address).toContainText("Sámara, Nicoya, Guanacaste, 50205");
  await expect(address.getByRole("link", { name: /Google Maps/ })).toBeVisible();
  await expect(address.getByRole("link", { name: /Waze/ })).toBeVisible();
  await expect(address.getByRole("link", { name: "Pedir Uber" })).toBeVisible();
  // FR-027: no key, so no map frame and nothing blocked by the CSP.
  await expect(guest.locator("iframe")).toHaveCount(0);

  // SC-001: the card, Wi-Fi and address start within the first two screens.
  for (const id of ["#checkin-title", "#wifi-title", "#address-title"]) {
    const box = await guest.locator(id).boundingBox();
    expect(box, id).not.toBeNull();
    expect(box!.y, `${id} starts within two screens`).toBeLessThan(PHONE.height * 2);
  }

  // Each Copiar is named by its field (WCAG 2.4.6).
  await address.getByRole("button", { name: "Copiar dirección" }).click();
  await expect(guest.locator("#copy-status")).toHaveText("Copiado");
  // While it shows «Copiado», that is also its name (WCAG 2.5.3); then «Copiar dirección» again.
  await expect(address.getByRole("button", { name: "Copiado" })).toBeVisible();
  expect(await guest.evaluate(() => navigator.clipboard.readText())).toBe(
    "Calle Ficticia 123; Sámara, Nicoya, Guanacaste, 50205",
  );

  const { violations } = await new AxeBuilder({ page: guest }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target) })),
    "axe violations on the guide home",
  ).toEqual([]);
  expect(errors, "console errors").toEqual([]);

  // The stay link, inside the stay: the card's code shows.
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/es$/);
  await card.getByRole("button", { name: "Mostrar código" }).click();
  await expect(card).toContainText(CARD_CODE);
  // Inside the stay the out-of-stay note stays hidden.
  await expect(outOfStay).toBeHidden();
  await expect(card.getByRole("button", { name: "Copiar Código de la caja" })).toBeVisible();
  await context.close();
});

test("guide v2: the install card prompts where the browser can install, and shows iPhone steps (R16)", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("guide-v2-install"));
  const guide = await publishGuide(page);
  const link = await propertyLink(page, guide);

  // A browser that can install fires beforeinstallprompt; «Instalar» opens its prompt, and an
  // accepted install hides the card.
  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await guest.evaluate(() => {
    const state = window as unknown as { prompted: boolean };
    state.prompted = false;
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {
        state.prompted = true;
      },
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });
  const install = guest.getByRole("region", { name: "Instala la guía en tu teléfono" });
  await expect(install).toBeVisible();
  await install.getByRole("button", { name: "Instalar" }).click();
  await expect
    .poll(() => guest.evaluate(() => (window as unknown as { prompted: boolean }).prompted))
    .toBe(true);
  await expect(install).toBeHidden();
  await context.close();

  // Safari on an iPhone never fires the event: the card shows the share-sheet steps instead.
  const iphone = await browser.newContext({
    locale: "es-CR",
    viewport: PHONE,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const ios = await iphone.newPage();
  await ios.goto(link);
  await expect(ios).toHaveURL(/\/es$/);
  const card = ios.getByRole("region", { name: "Instala la guía en tu teléfono" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Instalar" }).click();
  await expect(
    card.getByText("En Safari, toca Compartir y luego «Agregar a inicio»."),
  ).toBeVisible();
  await expect(card.getByRole("button", { name: "Instalar" })).toBeHidden();
  await iphone.close();
});

test("guide v2: the emergency page with the address, health center and urgent contact", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("guide-v2-sos"));
  const guide = await publishGuide(page);
  const house = (await (await page.request.get(`${guide.base}/house`)).json()) as {
    version: string;
  };
  const saved = await page.request.put(`${guide.base}/house`, {
    data: {
      version: house.version,
      checkInTime: "15:00",
      checkoutTime: "11:00",
      wifi: { network: null },
      accessMethod: "in_person",
      checkInNote: null,
      address: {
        country: "CR",
        districtCode: "50205",
        line1: "Calle Ficticia 123",
        unit: null,
        city: null,
        region: null,
        postalCode: null,
      },
      pin: { latitude: 9.8807, longitude: -85.5263 },
      healthCenter: {
        name: "Clínica Ficticia de Sámara",
        phone: "2222 0000",
        hours: "Abierta 24 horas",
        pin: { latitude: 9.91, longitude: -85.54 },
      },
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const contact = `/api/v1/workspaces/${guide.workspaceId}/contact`;
  const current = (await (await page.request.get(contact)).json()) as { version: number };
  const contactSaved = await page.request.put(contact, {
    data: {
      whatsappNumber: "50688887777",
      whatsappEnabled: true,
      email: null,
      emailEnabled: false,
      urgentPhone: "+506 8777 6666",
      version: current.version,
    },
  });
  expect(contactSaved.status(), await contactSaved.text()).toBe(200);

  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const link = (await page.locator(".share-url code").first().textContent()) ?? "";
  const context = await browser.newContext({ locale: "es-CR", viewport: PHONE });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await guest.goto(`${guest.url()}/emergency`);
  await expect(guest.getByRole("heading", { name: "Emergencias", level: 1 })).toBeVisible();

  // FR-028: the address to read out, with Copiar and the map link.
  const address = guest.getByRole("region", { name: "Dirección de la casa" });
  await expect(address).toContainText("Calle Ficticia 123");
  await expect(address).toContainText("Sámara, Nicoya, Guanacaste, 50205");
  await expect(address.getByRole("link", { name: "Abrir en el mapa" })).toBeVisible();

  // FR-029: the health center, its straight-line distance, directions and phone.
  const center = guest.getByRole("region", { name: "Centro de salud más cercano" });
  await expect(center).toContainText("Clínica Ficticia de Sámara");
  await expect(center).toContainText("Abierta 24 horas");
  await expect(center).toContainText("a 3,6 km en línea recta");
  await expect(center.getByRole("link", { name: "Cómo llegar" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.google\.com\/maps\//,
  );
  await expect(center.getByRole("link", { name: "Llamar" })).toHaveAttribute(
    "href",
    // A Costa Rica number typed without its country code gets +506.
    "tel:+50622220000",
  );

  // FR-030: the host's urgent phone, and WhatsApp.
  const host = guest.getByRole("region", { name: "Tu anfitrión" });
  await expect(host.getByRole("link", { name: "Llamar a tu anfitrión" })).toHaveAttribute(
    "href",
    "tel:+50687776666",
  );
  await expect(host.getByRole("link", { name: "Escribir por WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/50688887777",
  );

  const { violations } = await new AxeBuilder({ page: guest }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target) })),
    "axe violations on the emergency page",
  ).toEqual([]);
  await context.close();
});
