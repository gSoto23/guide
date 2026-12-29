import { expect, test, type Browser } from "@playwright/test";
import {
  addPoints,
  type BenefitsPlace,
  readyPlace,
  seedBusiness,
  stayLink,
} from "../helpers/benefits";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 044 Part C (image 4): «Compartir con tu grupo». A phone opened by the stay link shares the
 * stay's own link; a second phone opening it sees the same Benefits code and the same points. The
 * row isn't there on the house link or offline. Navigator.share is stubbed to record what would be
 * shared. All data is fictional.
 */
const SHARE_PLACE: BenefitsPlace = {
  country: "BO",
  timeZone: "America/La_Paz",
  pin: { latitude: -18.1789, longitude: -63.8753 },
  zone: { slug: "prueba-e2e-samaipata", name: "Prueba Samaipata", prefix: "ESM" },
};

async function phone(browser: Browser) {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 390, height: 844 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const shared: ShareData[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => void shared.push(data),
    });
  });
  return page;
}

test("spec 044 C: the group shares one stay's code and points", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const tag = `${Date.now() % 1_000_000}`;
  readyPlace(SHARE_PLACE);
  seedBusiness(SHARE_PLACE, {
    name: `Café Prueba ${tag}`,
    category: "food",
    discount: 10,
    conditionEs: "En todo el menú",
  });
  await signIn(page, uniqueEmail("share-group"));
  const guide = await publishGuide(page, { name: "Casa Grupo", place: SHARE_PLACE });
  const stay = await addStay(page, guide, 0);
  addPoints(stay.id, [60]);
  const link = await stayLink(page, guide, stay.id);

  // The house link alone: no row (FR-C06).
  const house = await phone(browser);
  await house.goto(await propertyLink(page, guide));
  await expect(house.getByRole("heading", { name: "Casa Grupo", level: 1 })).toBeVisible();
  await expect(house.locator("[data-share-open]")).toHaveCount(0);
  await house.context().close();

  // The phone that opened the stay link: the row under the code card, then the sheet.
  const first = await phone(browser);
  await first.goto(link);
  await expect(first).toHaveURL(/\/es$/);
  const row = first.getByRole("button", { name: /Compartir con tu grupo/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Todos suman a los mismos puntos");
  await row.click();
  const sheet = first.getByRole("dialog", { name: "Comparte la guía con tu grupo" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText(
    "Compártela solo con quienes se quedan contigo. Incluye información delicada, como la clave del Wi-Fi y los códigos de la puerta.",
  );
  const copy = sheet.getByRole("button", { name: "Copiar enlace" });
  await expect(copy).toBeEnabled();
  await expectNoViolationsAtBothSizes(first, "the share sheet");
  await copy.click();
  await expect(sheet.getByRole("status")).toHaveText("Enlace copiado");
  const copied = await first.evaluate(() => navigator.clipboard.readText());
  expect(new URL(copied).pathname).toBe(new URL(link).pathname);
  await sheet.getByRole("button", { name: "Compartir" }).click();
  const shared = await first.evaluate(() => (window as unknown as { shared: ShareData[] }).shared);
  expect(shared).toEqual([
    {
      title: "Casa Grupo",
      text: "Casa Grupo: la guía de nuestra estadía. Ábrela en tu celular.",
      url: copied,
    },
  ]);
  // Nothing of it stays on the device (FR-C04).
  const stored = await first.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain(new URL(link).pathname);
  await sheet.getByRole("button", { name: "Cerrar" }).click();

  // Offline, the row goes; back online, it returns.
  await first.context().setOffline(true);
  await expect(row).toBeHidden();
  await first.context().setOffline(false);
  await expect(row).toBeVisible();

  // A second phone opens the shared link: the same code and the same points (SC-004).
  const code = (await first.locator('[data-benefits-code="compact"]').innerText()).split("\n")[0];
  const second = await phone(browser);
  await second.goto(copied);
  await expect(second).toHaveURL(/\/es$/);
  await expect(second.locator('[data-benefits-code="compact"]')).toContainText(code!);
  for (const device of [first, second]) {
    await device.goto(`${device.url()}/benefits/points`);
    await expect(device.getByText("Tienes 60 puntos").first()).toBeVisible();
  }

  // Beneficios has the row too, in English as well.
  await second.goto(second.url().replace(/\/es\/benefits\/points$/, "/en/benefits"));
  await expect(second.getByRole("button", { name: /Share with your group/ })).toBeVisible();
  await first.context().close();
  await second.context().close();
});
