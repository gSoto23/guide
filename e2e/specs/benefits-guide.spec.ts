import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  EMPTY_PLACE,
  GUIDE_PLACE,
  readyPlace,
  seedBusiness,
  stayLink,
} from "../helpers/benefits";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, expectNoViolationsAtBothSizes } from "../helpers/staff";

/**
 * Spec 028 US2 and US3 (T031, T038): Guidesk Benefits in the guest guide. A house in the e2e zone
 * «Prueba Antigua» with a food business and a souvenir shop nearby and a tour 30 km away: the
 * property link shows today's stay's code, the stay link its own, an upcoming stay's link says the
 * code comes with the stay; the distance and category chips work without scripts, and the guide
 * keeps the distance for the session; a business shows its code in a sheet, or on a page without
 * scripts; a house in a country with no business has no Benefits. All data is fictional.
 */
const CODE = /^EAG-[0-9A-Z]{4}-[0-9A-Z]{4}$/;
const tabs = (guest: Page) => guest.getByRole("navigation", { name: "Secciones de la guía" });

async function guestPage(browser: Browser, options: { javaScriptEnabled?: boolean } = {}) {
  const context = await browser.newContext({
    locale: "es-CR",
    viewport: { width: 375, height: 812 },
    ...options,
  });
  return context.newPage();
}

test("Benefits in the guide: links, chips, businesses and the code sheet (spec 028 T031, T038)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const soda = `Soda Prueba ${tag}`;
  const shop = `Recuerdos Prueba ${tag}`;
  const tour = `Tour Volcán Prueba ${tag}`;
  readyPlace(GUIDE_PLACE);
  seedBusiness(GUIDE_PLACE, {
    name: soda,
    category: "food",
    discount: 10,
    conditionEs: "En consumo en el local",
  });
  seedBusiness(GUIDE_PLACE, {
    name: shop,
    category: "souvenirs",
    discount: 5,
    conditionEs: "En artesanías",
    souvenir: { name: `Taza ${tag}`, points: 20 },
  });
  // 30 km away: outside the default 10 km, inside 50 km.
  seedBusiness(
    GUIDE_PLACE,
    { name: tour, category: "tours", discount: 15, conditionEs: "En tours de medio día" },
    30_000,
  );

  await signIn(page, uniqueEmail("benefits-guide"));
  const guide = await publishGuide(page, { name: "Casa Guarumo", place: GUIDE_PLACE });
  const today = await addStay(page, guide, 0);
  const later = await addStay(page, guide, 10);
  const shared = await propertyLink(page, guide);

  // The property link during a stay: the home card and the tab, then G4 with today's code.
  const guest = await guestPage(browser);
  await guest.goto(shared);
  await expect(guest).toHaveURL(/\/es$/);
  const home = guest.locator("section.benefit-card");
  await expect(home.getByRole("heading", { name: "Guidesk Benefits" })).toBeVisible();
  await expect(home.locator(".benefit-code [translate=no]")).toHaveText(CODE);
  await tabs(guest).getByRole("link", { name: "Benefits" }).click();
  await expect(guest).toHaveURL(/\/es\/benefits$/);
  await expect(guest.getByRole("heading", { name: "Guidesk Benefits", level: 1 })).toBeVisible();
  await expect(guest.getByText("Descuentos en comercios cerca de la casa")).toBeVisible();
  const card = guest.locator("section.benefit-card");
  const code = (await card.locator(".benefit-code [translate=no]").textContent()) ?? "";
  expect(code).toMatch(CODE);
  // V1-09 (variant B): the card is compact; the QR waits in a sheet behind «Mostrar el QR en caja».
  await expect(card.getByRole("img", { name: "Código QR de tu código Benefits" })).toHaveCount(0);
  await expect(card.getByText("Tus puntos se ven con tu enlace de estadía")).toBeVisible();
  await card.getByRole("link", { name: "Mostrar el QR en caja" }).click();
  const qrSheet = guest.getByRole("dialog", { name: "Tu código" });
  await expect(qrSheet.getByRole("img", { name: "Código QR de tu código Benefits" })).toBeVisible();
  await expect(qrSheet.locator(".benefit-code-large [translate=no]")).toHaveText(code);
  await expect(qrSheet.getByText("Muéstralo en caja antes de pagar")).toBeVisible();
  await expectNoViolations(guest, "Benefits QR sheet");
  await qrSheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(qrSheet).toBeHidden();
  await expect(guest.getByRole("link", { name: new RegExp(soda) })).toBeVisible();
  await expect(guest.getByRole("link", { name: new RegExp(shop) })).toBeVisible();
  // The tour is 30 km away: not within the first 10 km.
  await expect(guest.getByRole("link", { name: new RegExp(tour) })).toHaveCount(0);
  // The founder's criterion (V1-09): the businesses show on the first screen, above the tab bar,
  // at 390 and 1280 px.
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await guest.setViewportSize(size);
    await guest.evaluate(() => window.scrollTo(0, 0));
    const first = await guest.locator(".business-card").first().boundingBox();
    const bar = await tabs(guest).boundingBox();
    expect(first, `first business at ${size.width} px`).not.toBeNull();
    expect(first!.y + first!.height, `first business at ${size.width} px`).toBeLessThanOrEqual(
      bar!.y,
    );
  }
  await guest.setViewportSize({ width: 375, height: 812 });
  await expectNoViolations(guest, "Benefits list, 375 px");
  await guest.setViewportSize({ width: 1280, height: 900 });
  await expectNoViolations(guest, "Benefits list, 1280 px");
  await guest.setViewportSize({ width: 375, height: 812 });

  // G5, a food business: the offer, and the code in a sheet that keeps focus and gives it back.
  await guest.getByRole("link", { name: new RegExp(soda) }).click();
  await expect(guest.getByRole("heading", { name: soda, level: 1 })).toBeVisible();
  await expect(guest.locator(".business-offer")).toContainText("10");
  await expect(guest.getByText("En consumo en el local")).toBeVisible();
  await expectNoViolationsAtBothSizes(guest, "food business");
  const show = guest.getByRole("link", { name: "Mostrar mi código", exact: true });
  await show.click();
  const sheet = guest.getByRole("dialog", { name: "Tu código" });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".benefit-code [translate=no]")).toHaveText(code);
  await expect(sheet.getByRole("button", { name: "Cerrar" })).toBeFocused();
  await expectNoViolationsAtBothSizes(guest, "code sheet");
  await guest.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(show).toBeFocused();

  // The souvenir shop: where points are redeemed and its catalog.
  await guest.goBack();
  await guest.getByRole("link", { name: new RegExp(shop) }).click();
  await expect(guest.getByRole("heading", { name: shop, level: 1 })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Aquí canjeas tus puntos" })).toBeVisible();
  await expect(guest.getByText(`Taza ${tag}`)).toBeVisible();
  await expect(guest.getByRole("link", { name: "Mostrar mi código para canjear" })).toBeVisible();
  await expectNoViolations(guest, "souvenir shop");
  await guest.context().close();

  // The stay link during the stay: the same code, and the points.
  const stayGuest = await guestPage(browser);
  await stayGuest.goto(await stayLink(page, guide, today.id));
  await expect(stayGuest).toHaveURL(/\/es$/);
  await tabs(stayGuest).getByRole("link", { name: "Benefits" }).click();
  await expect(stayGuest.locator("section.benefit-card .benefit-code [translate=no]")).toHaveText(
    code,
  );
  await expect(stayGuest.getByText("Tienes 0 puntos").first()).toBeVisible();
  await stayGuest.context().close();

  // An upcoming stay's link: the code comes with the stay, even though the house has one today.
  const early = await guestPage(browser);
  await early.goto(await stayLink(page, guide, later.id));
  await tabs(early).getByRole("link", { name: "Benefits" }).click();
  const earlyCard = early.locator("section.benefit-card");
  await expect(earlyCard).toContainText("Tu código aparece durante tu estadía");
  await expect(earlyCard.locator(".benefit-code")).toHaveCount(0);
  await early.context().close();

  // The distance chips: 25 km has no tour yet, so the empty message links to 50 km; the guide
  // keeps 50 km for the session, so the tab bar's Benefits opens there again.
  const near = await guestPage(browser);
  await near.goto(shared);
  await tabs(near).getByRole("link", { name: "Benefits" }).click();
  const distance = near.getByRole("navigation", { name: "Distancia" });
  await expect(distance.getByRole("link", { name: "10 km" })).toHaveAttribute("aria-current", "page");
  await distance.getByRole("link", { name: "25 km" }).click();
  await near.getByRole("navigation", { name: "Categorías" }).getByRole("link", { name: "Tours" }).click();
  await expect(near).toHaveURL(/\/benefits\?r=25&c=tours$/);
  await expect(near.getByText("No hay comercios de Tours a menos de 25 km de la casa.")).toBeVisible();
  await expectNoViolations(near, "Benefits with nothing that close");
  await near.getByRole("link", { name: "Ver a 50 km" }).click();
  await expect(near.getByRole("link", { name: new RegExp(tour) })).toContainText(/a 30,\d km/);
  await tabs(near).getByRole("link", { name: "Benefits" }).click();
  await expect(near).toHaveURL(/\/benefits\?r=50$/);
  await expect(near.getByRole("link", { name: new RegExp(tour) })).toBeVisible();
  await distance.getByRole("link", { name: "Todo el país" }).click();
  await expect(near).toHaveURL(/\/benefits\?r=country$/);
  await expect(near.getByRole("link", { name: new RegExp(soda) })).toBeVisible();
  await near.context().close();

  // Without scripts: the chips are links, and «Mostrar mi código» opens the code page.
  const plain = await guestPage(browser, { javaScriptEnabled: false });
  await plain.goto(shared);
  await plain.goto(`${plain.url()}/benefits?c=souvenirs`);
  const chips = plain.getByRole("navigation", { name: "Categorías" });
  await expect(chips.getByRole("link", { name: "Souvenirs" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(plain.getByRole("link", { name: new RegExp(shop) })).toBeVisible();
  await expect(plain.getByRole("link", { name: new RegExp(soda) })).toHaveCount(0);
  await chips.getByRole("link", { name: "Comida" }).click();
  await expect(plain).toHaveURL(/\/benefits\?r=10&c=food$/);
  await plain.getByRole("link", { name: new RegExp(soda) }).click();
  await plain.getByRole("link", { name: "Mostrar mi código", exact: true }).click();
  await expect(plain).toHaveURL(/\/benefits\/[0-9a-f-]{36}\/code$/);
  await expect(plain.locator(".benefit-code-large [translate=no]")).toHaveText(code);
  const codePage = plain.url();
  await plain.context().close();
  // axe runs as a script, so the code page is checked in a page that runs them.
  const checked = await guestPage(browser);
  await checked.goto(codePage);
  await expect(checked.locator(".benefit-code-large [translate=no]")).toHaveText(code);
  await expectNoViolationsAtBothSizes(checked, "code page");
  await checked.context().close();

  // A country with no business: no tab, no home card, and /benefits goes home (Q12).
  const empty = await publishGuide(page, { name: "Casa Vacía", place: EMPTY_PLACE });
  await addStay(page, empty, 0);
  const none = await guestPage(browser);
  await none.goto(await propertyLink(page, empty));
  await expect(none.getByRole("heading", { name: "Casa Vacía", level: 1 })).toBeVisible();
  await expect(tabs(none).getByRole("link", { name: "Benefits" })).toHaveCount(0);
  await expect(none.locator("section.benefit-card")).toHaveCount(0);
  const homeUrl = none.url();
  await none.goto(`${homeUrl}/benefits`);
  await expect(none).toHaveURL(homeUrl);
  await none.context().close();
});
