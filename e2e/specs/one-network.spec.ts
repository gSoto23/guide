import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink, type BenefitsPlace } from "../helpers/benefits";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolationsAtBothSizes } from "../helpers/staff";
import { PORTAL_URL } from "../helpers/urls";

/**
 * Spec 039 US1 (T019; FR-003, SC-002): one network. In a country no other spec uses, the houses of
 * two accounts list the same two sodas on Beneficios. All data is fictional.
 */
const PLACE: BenefitsPlace = {
  country: "EC",
  timeZone: "Pacific/Galapagos",
  pin: { latitude: -0.7432, longitude: -90.3134 },
  zone: { slug: "prueba-e2e-galapagos", name: "Prueba Galápagos", prefix: "EGL" },
};

async function guestOf(browser: Browser, host: Page, name: string): Promise<Page> {
  await signIn(host, uniqueEmail("one-network"));
  const guide = await publishGuide(host, { name, place: PLACE });
  const stay = await addStay(host, guide, 0, 4);
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
  });
  const guest = await context.newPage();
  await guest.goto(await stayLink(host, guide, stay.id));
  await expect(guest).toHaveURL(/\/es$/);
  await guest
    .getByRole("navigation", { name: "Secciones de la guía" })
    .getByRole("link", { name: "Beneficios" })
    .click();
  return guest;
}

test("every house sees the same network (spec 039 T019)", async ({ page, browser }) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const sodas = [`Soda Una ${tag}`, `Soda Dos ${tag}`];
  readyPlace(PLACE);
  seedBusiness(PLACE, { name: sodas[0]!, category: "food", discount: 10, conditionEs: "En consumo" });
  seedBusiness(
    PLACE,
    { name: sodas[1]!, category: "food", discount: 15, conditionEs: "En todo el menú" },
    500,
  );

  const second = await browser.newContext({ baseURL: PORTAL_URL, locale: "es-CR" });
  const guests = [
    await guestOf(browser, page, `Casa Una ${tag}`),
    await guestOf(browser, await second.newPage(), `Casa Dos ${tag}`),
  ];
  for (const guest of guests) {
    for (const soda of sodas) {
      await expect(guest.getByRole("link", { name: new RegExp(soda) })).toBeVisible();
    }
  }
  await expectNoViolationsAtBothSizes(guests[0]!, "Benefits list of one network");
  for (const guest of guests) await guest.context().close();
  await second.close();
});
