import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addStay, guestLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectWholeWords } from "../helpers/text";

/**
 * Spec 026 US1 and spec 036b US6 (T009, T020): the guide home's «Llegada» block, whose rows open
 * the check-in, Wi-Fi and «Cómo llegar» sheets. The property link shows placeholders and no code
 * in the HTML; the stay link shows the code; the copy buttons copy; with no Maps key there is no
 * frame and no console error; nothing is cut at 390 or 1440 px; without the script each row opens
 * the «Llegada» page. All data is fictional.
 */
const CARD_CODE = "731904";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHONE = { width: 390, height: 844 };

async function expectNoViolations(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target) })),
    `axe violations on the ${where}`,
  ).toEqual([]);
}

test("guide v2: «Llegada» and its sheets (spec 036b US6)", async ({ page, browser }) => {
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
  // Spec 040 FR-H05: «Llegada» opens with a stay; an upcoming one keeps its codes for the stay.
  const upcoming = await addStay(page, guide, 10);
  const upcomingLink = (
    (await (
      await page.request.post(`${guide.base}/share/stays/${upcoming.id}/link`, { data: {} })
    ).json()) as { url: string }
  ).url;

  await page.goto(`/es/properties/${guide.propertyId}/share`);
  const link = (await page.locator(".share-url code").first().textContent()) ?? "";
  await page.getByRole("button", { name: "Copiar enlace de estadía" }).first().click();
  const stayLink = (await page.locator(".stay-row .share-url code").first().textContent()) ?? "";

  // The house link: the house, its bar and its language menu.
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
  // GH-4 (FR-041): the tab icon has a hashed name that the build serves.
  const favicon = (await guest.locator('link[rel="icon"]').getAttribute("href")) ?? "";
  expect(favicon).toMatch(/^\/assets\/favicon\.[0-9a-f]{10}\.svg$/);
  expect((await guest.request.get(new URL(favicon, guest.url()).href)).status()).toBe(200);
  // Spec 036b FR-015 (G-06): the preview's note never shows on a guest's link.
  const outOfStay = guest.getByText("Los bloques y el chat se ven igual que durante la estadía.");
  await expect(outOfStay).toHaveCount(0);
  // Spec 038 FR-008, FR-009: the button says «Emergencia», and the language shows as «ES».
  await expect(
    guest.locator("#bar").getByRole("link", { name: "Emergencia", exact: true }),
  ).toBeVisible();
  await expect(guest.locator(".bar-lang-code")).toHaveText("ES");
  await expect(guest.locator(".bar-lang-name")).toBeHidden();
  // FR-029: the first Tab shows «Saltar al contenido»; the language button says when it is open.
  await guest.keyboard.press("Tab");
  const skip = guest.getByRole("link", { name: "Saltar al contenido" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  const language = guest.getByRole("button", { name: /^Idioma: ES, Español/ });
  await expect(language).toHaveAttribute("aria-expanded", "false");
  // The skip link covers the bar while it has the focus, as it should.
  await language.focus();
  await language.click();
  await expect(guest.locator("#lang-menu")).toBeVisible();
  await expect(language).toHaveAttribute("aria-expanded", "true");
  await guest.keyboard.press("Escape");
  await expect(language).toHaveAttribute("aria-expanded", "false");
  await expect(guest.locator("details.arrival")).toHaveCount(0);

  // An upcoming stay's link: «Llegada» with the stay's days, and no code anywhere in the page.
  await guest.goto(upcomingLink);
  await expect(guest).toHaveURL(/\/es$/);

  // Spec 036b GH-2: «Llegada», open, three one-line rows with their summaries (FR-032, FR-033).
  const arrival = guest.locator("details.arrival");
  await expect(arrival).toHaveAttribute("open", "");
  const checkInRow = arrival.getByRole("link", { name: /^Check-in/ });
  const wifiRow = arrival.getByRole("link", { name: /^Wi-Fi/ });
  const directionsRow = arrival.getByRole("link", { name: /^Cómo llegar/ });
  // Each end keeps its words together with no-break spaces (spec 045 FR-B03).
  await expect(checkInRow).toContainText(/15:00\s→\s.+,\s11:00/);
  await expect(wifiRow).toContainText("Red CasaColibri");
  await expect(directionsRow).toContainText("Sámara, Nicoya");
  // SC-006: the block starts on the first screen.
  const top = await arrival.boundingBox();
  expect(top!.y, "«Llegada» starts on the first screen").toBeLessThan(PHONE.height);
  await expectWholeWords(guest, "main", "home at 390 px");

  // Check-in opens in a sheet: the day, the method, the note, and when the code shows.
  await checkInRow.click();
  const checkIn = guest.getByRole("dialog", { name: "Check-in" });
  await expect(checkIn).toBeVisible();
  // Spec 040 FR-A01: it opens with its title focused, which shows no ring (iOS Safari drew one on
  // the ✕ after a tap); Tab reaches «Cerrar», whose ring follows its circle.
  const checkInTitle = checkIn.getByRole("heading", { name: "Check-in" });
  await expect(checkInTitle).toBeFocused();
  expect(await checkInTitle.evaluate((title) => getComputedStyle(title).outlineStyle)).toBe("none");
  await guest.keyboard.press("Tab");
  const checkInClose = checkIn.getByRole("button", { name: "Cerrar" });
  await expect(checkInClose).toBeFocused();
  expect(await checkInClose.evaluate((close) => getComputedStyle(close).borderRadius)).toBe(
    "999px",
  );
  await expect(checkIn).toContainText("Entrada, desde las 15:00");
  await expect(checkIn).toContainText("Acceso: caja de llaves");
  await expect(checkIn).toContainText("La caja está junto al portón verde.");
  await expect(checkIn.getByText(/^Disponible desde el /)).toBeVisible();
  expect(await guest.content()).not.toContain(CARD_CODE);
  await expectWholeWords(guest, "dialog[open]", "check-in sheet");
  await expectNoViolations(guest, "check-in sheet");
  // FR-036: Esc closes it and focus returns to its row.
  await guest.keyboard.press("Escape");
  await expect(checkIn).toBeHidden();
  await expect(checkInRow).toBeFocused();

  // Wi-Fi: the network with an icon-only copy button named by its field (FR-039).
  await wifiRow.click();
  const wifi = guest.getByRole("dialog", { name: "Wi-Fi" });
  await expect(wifi.getByText("CasaColibri")).toBeVisible();
  await wifi.getByRole("button", { name: "Copiar red del Wi-Fi" }).click();
  expect(await guest.evaluate(() => navigator.clipboard.readText())).toBe("CasaColibri");
  await wifi.getByRole("button", { name: "Cerrar" }).click();
  await expect(wifi).toBeHidden();
  await expect(wifiRow).toBeFocused();

  // «Cómo llegar»: the address, the map buttons, and no frame without a key (FR-027).
  await directionsRow.click();
  const directions = guest.getByRole("dialog", { name: "Cómo llegar" });
  await expect(directions).toContainText("Sámara, Nicoya, Guanacaste, 50205");
  // GH-3 (FR-040): three equal buttons of 44 px or more, each with its logo and its whole name. The
  // logo is over the name at 375 px and beside it at 1440 px; at 320 px the buttons stack.
  const apps = [
    ["Abrir en Google Maps", "Google Maps"],
    ["Abrir en Waze", "Waze"],
    ["Pedir un Uber", "Uber"],
  ] as const;
  for (const [width, shape] of [
    [320, "stacked"],
    [375, "logo over name"],
    [1440, "logo beside name"],
  ] as const) {
    await guest.setViewportSize({ width, height: width === 1440 ? 900 : PHONE.height });
    // The boxes are compared with each other, so the sheet must have stopped sliding.
    await directions.evaluate((sheet) =>
      Promise.all(sheet.getAnimations().map((animation) => animation.finished)),
    );
    const boxes = [];
    for (const [name, label] of apps) {
      const where = `${label} at ${width} px`;
      const button = directions.getByRole("link", { name });
      await expect(button, where).toBeVisible();
      const mark = button.locator("img.map-mark");
      expect(
        await mark.evaluate((image: HTMLImageElement) => image.naturalWidth),
        where,
      ).toBeGreaterThan(0);
      const box = (await button.boundingBox())!;
      const logo = (await mark.boundingBox())!;
      const text = (await button.getByText(label, { exact: true }).boundingBox())!;
      expect(Math.round(box.height), where).toBeGreaterThanOrEqual(44);
      expect([Math.round(logo.width), Math.round(logo.height)], where).toEqual([24, 24]);
      expect(text.x, `${where}: the name starts inside`).toBeGreaterThanOrEqual(box.x);
      expect(text.x + text.width, `${where}: the name ends inside`).toBeLessThanOrEqual(
        box.x + box.width,
      );
      if (shape === "logo over name") expect(text.y, where).toBeGreaterThanOrEqual(logo.y + 24);
      else expect(text.x, where).toBeGreaterThanOrEqual(logo.x + 24);
      boxes.push(box);
    }
    for (const side of ["width", "height"] as const) {
      const sizes = boxes.map((box) => box[side]);
      expect(Math.max(...sizes) - Math.min(...sizes), `${side} at ${width} px`).toBeLessThan(1);
    }
    const rows = new Set(boxes.map((box) => Math.round(box.y))).size;
    expect(rows, `rows at ${width} px`).toBe(shape === "stacked" ? 3 : 1);
    await expectWholeWords(guest, "dialog[open]", `«Cómo llegar» sheet at ${width} px`);
  }
  await guest.setViewportSize(PHONE);
  await expect(guest.locator("iframe")).toHaveCount(0);
  await directions.getByRole("button", { name: "Copiar dirección" }).click();
  await expect(guest.locator("#copy-status")).toHaveText("Copiado");
  // While it shows «Copiado», that is also its name (WCAG 2.5.3), and the check replaces the icon.
  const copied = directions.getByRole("button", { name: "Copiado" });
  await expect(copied).toBeVisible();
  await expect(copied.locator(".copy-done")).toBeVisible();
  await expect(copied.locator(".copy-idle")).toBeHidden();
  await expect(directions.getByRole("button", { name: "Copiar dirección" })).toBeVisible();
  await expect(directions.locator(".copy-idle")).toBeVisible();
  expect(await guest.evaluate(() => navigator.clipboard.readText())).toBe(
    "Calle Ficticia 123; Sámara, Nicoya, Guanacaste, 50205",
  );
  await expectWholeWords(guest, "dialog[open]", "«Cómo llegar» sheet");
  await guest.keyboard.press("Escape");

  // FR-034: the heading folds and unfolds the rows.
  await arrival.locator("summary").click();
  await expect(checkInRow).toBeHidden();
  await arrival.locator("summary").click();
  await expect(checkInRow).toBeVisible();

  await expectNoViolations(guest, "guide home");
  expect(errors, "console errors").toEqual([]);

  // Nothing is cut at 1440 px either (FR-039); the side by side is in benefits-guide.
  await guest.setViewportSize({ width: 1440, height: 900 });
  await expectWholeWords(guest, "main", "home at 1440 px");
  await guest.setViewportSize(PHONE);

  // The stay link, inside the stay: the card's code shows in the check-in sheet.
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/es$/);
  await expect(outOfStay).toHaveCount(0);
  await checkInRow.click();
  await checkIn.getByRole("button", { name: "Mostrar código" }).click();
  await expect(checkIn).toContainText(CARD_CODE);
  await expect(checkIn.getByRole("button", { name: "Copiar Código de la caja" })).toBeVisible();
  // FR-016 (G-07): in a block, a code stays inside its sentence as a chip that shows it in place,
  // and the note after the paragraph says the host sees when.
  await guest.goto(stayLink);
  await guest.locator("a.tile", { hasText: "Bienvenida y check-in" }).click();
  // FR-027 (G-11): once its title scrolls away, the bar names the block, with a back link of at
  // least 44 × 44 px.
  await guest.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(guest.locator(".bar-name:visible")).toHaveText("Bienvenida y check-in");
  await guest.evaluate(() => window.scrollTo(0, 0));
  const backLink = (await guest.locator(".bar-back").boundingBox())!;
  expect(Math.min(backLink.width, backLink.height)).toBeGreaterThanOrEqual(44);
  const sentence = guest.locator("p", { hasText: "Abre la caja de llaves con" });
  const chip = sentence.locator(".locked-chip");
  await expect(chip).toHaveCount(1);
  await chip.getByRole("button", { name: "Mostrar código" }).click();
  await expect(chip.locator(".locked-value")).toBeVisible();
  await expect(sentence.locator("+ p.locked-note")).toHaveText(
    "Tu anfitrión puede ver cuándo se vio el código.",
  );
  await expectNoViolations(guest, "a block with a code chip");
  // The stay session goes with the phone; the house link opens its guide.
  const storageState = await context.storageState();
  await context.close();

  // Without the script, a row is a link to the «Llegada» page at its part (FR-036).
  const plain = await browser.newContext({
    locale: "es-CR",
    viewport: PHONE,
    javaScriptEnabled: false,
    storageState,
  });
  const noScript = await plain.newPage();
  await noScript.goto(link);
  await noScript.locator("details.arrival").getByRole("link", { name: /^Wi-Fi/ }).click();
  await expect(noScript).toHaveURL(/\/es\/arrival#wifi$/);
  await expect(noScript.getByRole("heading", { name: "Llegada", level: 1 })).toBeVisible();
  await expect(noScript.locator("#wifi")).toContainText("CasaColibri");
  await expect(noScript.locator("#checkin")).toContainText("Acceso: caja de llaves");
  // FR-016: without the script the chip keeps the sentence, masked, and the note says how to see it.
  await noScript.goto(link);
  await noScript.locator("a.tile", { hasText: "Bienvenida y check-in" }).click();
  const masked = noScript.locator("p", { hasText: "Abre la caja de llaves con" });
  const maskedChip = masked.locator(".locked-chip");
  await expect(maskedChip).toContainText("••••");
  // The lock and the dots share a line, so the chip stays inside the sentence.
  const lock = (await maskedChip.locator(".icon").boundingBox())!;
  const dots = (await maskedChip.locator(".locked-dots").boundingBox())!;
  expect(lock.y).toBeGreaterThanOrEqual(dots.y - 2);
  expect(lock.y + lock.height).toBeLessThanOrEqual(dots.y + dots.height + 2);
  await expect(masked.getByRole("button")).toHaveCount(0);
  await expect(masked.locator("+ p.locked-note")).toHaveText(
    "El código se ve con tu enlace de estadía.",
  );
  await plain.close();
});

test("guide v2: the install card prompts where the browser can install, and shows iPhone steps (R16)", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("guide-v2-install"));
  const guide = await publishGuide(page);
  const link = await guestLink(page, guide);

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
  // Spec 040 FR-H05: the house link alone gives Emergencias without the house's address.
  const address = guest.getByRole("region", { name: "Dirección de la casa" });
  await expect(address).toHaveCount(0);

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

  // FR-028: with a stay, the address to read out, with Copiar and the map link.
  const stay = await addStay(page, guide, 0);
  const copied = await page.request.post(`${guide.base}/share/stays/${stay.id}/link`, {
    data: {},
  });
  await guest.goto(((await copied.json()) as { url: string }).url);
  await expect(guest).toHaveURL(/\/es$/);
  await guest.goto(`${guest.url()}/emergency`);
  await expect(address).toContainText("Calle Ficticia 123");
  await expect(address).toContainText("Sámara, Nicoya, Guanacaste, 50205");
  await expect(address.getByRole("link", { name: "Abrir en el mapa" })).toBeVisible();
  await context.close();
});
