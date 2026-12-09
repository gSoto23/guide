import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Spec 026 US1 (T028, quickstart 5–7): the guide home with the check-in card, Wi-Fi and «Cómo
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

  await address.getByRole("button", { name: "Copiar" }).click();
  await expect(guest.locator("#copy-status")).toHaveText("Copiado");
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
  await context.close();
});
