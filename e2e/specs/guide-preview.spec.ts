import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { LOCKBOX, WIFI_PASSWORD, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations } from "../helpers/staff";

/**
 * Spec 032b US2 and 032c US3 (quickstart 6): the preview is the guest page itself, as each guest
 * sees it, and never a code's value. The stay link shows a sample stay and the codes masked behind
 * an inert «Mostrar código»; the house's QR shows the house and Emergencias (spec 040 FR-H05);
 * outside a stay, the house says the stay ended. Blocks open inside the preview, the guide's language follows
 * the «Idioma» choice, and the host's screen stays in Spanish. The test chat answers from the
 * published guide (its replies are covered by chat-us6 and settings-us5). Fake model; fictional
 * data.
 */
const guestPage = (page: Page) => page.frameLocator('iframe[title="Vista previa de la guía"]');

/** Spec 040 item 17: the Check-in row, which shows the sample stay's days in the stay view. */
const stayDays = (guest: FrameLocator) => guest.locator("details.arrival [data-checkin-summary]");

/** Every control ends before the phone, whole, with no sideways scroll, from 1024 to 1440 px. */
async function expectControlsBesidePhone(page: Page, group: string, title: string): Promise<void> {
  const radios = page.getByRole("group", { name: group }).getByRole("radio");
  await expect(radios).toHaveCount(3);
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const phone = (await page.locator(`iframe[title="${title}"]`).boundingBox())!;
    expect(phone.width, `the phone at ${width} px`).toBeGreaterThanOrEqual(width < 1280 ? 360 : 390);
    const options = await page
      .locator(".preview-modes label:visible, .preview-modes .button:visible, .preview-controls .test-chat")
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          text: node.textContent?.trim().slice(0, 40) ?? "",
          right: node.getBoundingClientRect().right,
          cut: node.scrollWidth > node.clientWidth + 1,
        })),
      );
    expect(options.length).toBeGreaterThan(5);
    for (const option of options) {
      const where = `«${option.text}» at ${width} px`;
      expect(option.right, `${where}: ends before the phone`).toBeLessThan(phone.x);
      expect(option.cut, `${where}: cut`).toBe(false);
    }
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways, `sideways scroll at ${width} px`).toBeLessThanOrEqual(0);
  }
}

test("the preview shows the guest page for each guest, codes hidden", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("guide-preview"));
  const guide = await publishGuide(page);

  const response = await page.goto(`/es/properties/${guide.propertyId}/guide/preview`);
  // Spec 032c R3: the map frame is allowed here, with no Maps script (ADR-0011).
  const csp = response?.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("frame-src https://www.google.com");
  expect(csp).not.toContain("maps.googleapis.com");
  await expect(page.getByRole("heading", { name: "Casa Colibrí · Vista previa" })).toBeVisible();
  // Spec 035 R3: on a phone «Ver como» is a select.
  const views = page.getByRole("combobox", { name: "Ver como" });
  // Spec 040 FR-H09a: with no view in the address, the preview is the guest during their stay.
  await expect(views).toHaveValue("stay");
  // The longest name fits whole, with room for the arrow, on the narrowest phones. Measured in
  // Arial, as wide as the iPhone's and Android's own fonts (CI's default font is wider).
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    const spare = await views.evaluate((select: HTMLSelectElement) => {
      const style = getComputedStyle(select);
      const context = document.createElement("canvas").getContext("2d")!;
      context.font = `${style.fontSize} Arial`;
      const longest = Math.max(
        ...[...select.options].map((option) => context.measureText(option.text).width),
      );
      return (
        select.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        longest
      );
    });
    expect(spare, `«Ver como» at ${width} px`).toBeGreaterThanOrEqual(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const guest = guestPage(page);
  await expect(guest.getByRole("heading", { name: "Casa Colibrí", level: 1 })).toBeVisible();
  // 032c staging F1: a `srcdoc` document, so the map's request carries the portal's origin as
  // the referrer that the Maps key allows (a frame without `src` sends none).
  expect(page.frames().some((frame) => frame.url() === "about:srcdoc")).toBe(true);

  // The skip link stays inside the frame.
  await guest.getByRole("link", { name: "Saltar al contenido" }).focus();
  await page.keyboard.press("Enter");
  await expect(guest.locator("main")).toBeFocused();

  // With the stay link: a sample stay in «Llegada», whose rows open their sheets inside the
  // preview, as for a guest (spec 036b).
  await expect(stayDays(guest)).toContainText("→");
  const arrival = guest.locator("details.arrival");
  await arrival.getByRole("link", { name: /^Cómo llegar/ }).click();
  const directions = guest.getByRole("dialog", { name: "Cómo llegar" });
  await expect(directions.getByText("Calle Ficticia 123")).toBeVisible();
  await expect(directions.getByRole("link", { name: "Abrir en Waze" })).toBeVisible();
  await directions.getByRole("button", { name: "Cerrar" }).click();
  await expect(directions).toBeHidden();
  await expect(guest.getByRole("navigation", { name: "Secciones de la guía" })).toBeVisible();
  // A tile opens the block inside the preview, the code masked behind an inert «Mostrar código».
  await guest.getByRole("link", { name: /Bienvenida y check-in/ }).click();
  await expect(guest.getByRole("heading", { name: "Bienvenida y check-in", level: 1 })).toBeVisible();
  await expect(guest.getByText(/Abre la caja de llaves con/)).toBeVisible();
  await expect(guest.getByText("••••").first()).toBeVisible();
  await guest.getByRole("button", { name: "Mostrar código" }).first().click();
  await expect(guest.getByText("••••").first()).toBeVisible();
  await guest.getByRole("banner").getByRole("link", { name: "Inicio" }).click();
  await expect(guest.getByRole("heading", { name: "Casa Colibrí", level: 1 })).toBeVisible();

  // Spec 040 FR-H05: anyone with the house's QR gets the house and Emergencias, nothing else.
  await views.selectOption({ label: "Cualquiera con el enlace de la casa" });
  await expect(page).toHaveURL(/view=property/);
  await expect(guest.getByText("Abre el enlace que te envió tu anfitrión")).toBeVisible();
  await expect(guest.locator("details.arrival")).toHaveCount(0);

  await views.selectOption({ label: "Huésped que ya se fue" });
  await expect(page).toHaveURL(/view=outside/);
  // 032c staging F2: the house, with the banner a guest gets once their stay ended.
  await expect(
    guest.getByRole("status").filter({ hasText: "Esta estadía ya terminó." }),
  ).toBeVisible();
  await expect(guest.locator("details.arrival")).toHaveCount(0);

  // In English the guest's labels are English; the host's screen stays in Spanish.
  await page.getByRole("group", { name: "Idioma" }).getByRole("link", { name: "Inglés" }).click();
  await expect(page).toHaveURL(/lang=en/);
  await expect(guest.locator("html")).toHaveAttribute("lang", "en");
  await expect(guest.getByText("Open the link your host sent you")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Casa Colibrí · Vista previa" })).toBeVisible();

  // No view ever shows a code's value.
  for (const view of ["property", "stay", "outside"]) {
    await page.goto(`/es/properties/${guide.propertyId}/guide/preview?view=${view}`);
    await expect(guest.getByRole("heading", { name: "Casa Colibrí", level: 1 })).toBeVisible();
    const text = (await guest.locator("body").textContent()) ?? "";
    expect(text, view).not.toContain(LOCKBOX);
    expect(text, view).not.toContain(WIFI_PASSWORD);
  }

  // On a phone, the test chat opens as a sheet beside the preview.
  await page.getByRole("button", { name: "Probar el chat" }).click();
  const chat = page.getByRole("dialog");
  await expect(chat.getByText("Responde con la guía publicada. Nadie recibe nada.")).toBeVisible();
  await expect(chat.getByText(/^Hasta 30 pruebas al día por cuenta\./)).toBeVisible();
  await chat.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("on a desktop the guest page is a phone beside the controls", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, uniqueEmail("guide-preview-desktop"));
  const guide = await publishGuide(page);
  await page.goto(`/es/properties/${guide.propertyId}/guide/preview?view=stay`);
  const guest = guestPage(page);
  await expect(stayDays(guest)).toContainText("→");
  const frame = page.locator('iframe[title="Vista previa de la guía"]');
  const box = await frame.boundingBox();
  expect(box?.width).toBe(390);
  // The three guests are radios beside the phone, one per row: none covers it or is cut, and the
  // page never scrolls sideways (founder, 2026-12-16).
  await expectControlsBesidePhone(page, "Ver como", "Vista previa de la guía");
  await page.goto(`/en/properties/${guide.propertyId}/guide/preview?view=stay`);
  await expectControlsBesidePhone(page, "View as", "Guide preview");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/es/properties/${guide.propertyId}/guide/preview?view=stay`);
  const guests = page.getByRole("group", { name: "Ver como" });
  await guests.getByRole("radio", { name: "Cualquiera con el enlace de la casa" }).check();
  await expect(page).toHaveURL(/view=property/);
  // Spec 040 FR-H05: the house's QR alone shows the house, with no «Llegada».
  await expect(guest.getByText("Abre el enlace que te envió tu anfitrión")).toBeVisible();
  await expect(guest.locator("details.arrival")).toHaveCount(0);
  await guests.getByRole("radio", { name: "Huésped durante su estadía" }).check();
  await expect(page).toHaveURL(/view=stay/);
  await expect(stayDays(guest)).toContainText("→");
  await expectNoViolations(page, "preview with the radios beside the phone");
  // Two quick choices: the first one's request is cancelled, so its late answer never shows.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const first = /\/api\/.*\/guide\/preview\?.*view=property/;
  await page.route(first, async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  const asked = page.waitForRequest(first);
  await guests.getByRole("radio", { name: "Cualquiera con el enlace de la casa" }).check();
  const request = await asked;
  const cancelled = page.waitForEvent("requestfailed", (failed) => failed === request);
  await guests.getByRole("radio", { name: "Huésped durante su estadía" }).check();
  await cancelled;
  release();
  await expect(stayDays(guest)).toContainText("→");
  await expect(page.locator(".preview-phone .alert")).toHaveCount(0);
  // Emergency, Benefits and Extras do nothing in the preview; Waze, in «Cómo llegar», opens in a
  // new tab.
  const before = page.url();
  await guest.getByRole("link", { name: "Emergencia" }).first().click();
  expect(page.url()).toBe(before);
  await expect(stayDays(guest)).toContainText("→");
  // No request leaves the machine: the new tab gets an empty page.
  await page.context().route(/^https:\/\/(www\.)?waze\.com\//, (route) =>
    route.fulfill({ contentType: "text/html", body: "" }),
  );
  await guest.locator("details.arrival").getByRole("link", { name: /^Cómo llegar/ }).click();
  const popup = page.waitForEvent("popup");
  await guest.getByRole("link", { name: "Abrir en Waze" }).click();
  const waze = await popup;
  expect(waze.url()).toMatch(/^https:\/\/(www\.)?waze\.com\//);
  await waze.close();
});
