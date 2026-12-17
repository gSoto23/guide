import { expect, test, type Browser, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink, type BenefitsPlace } from "../helpers/benefits";
import { clearGuestLimit } from "../helpers/db";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { businessIdOf } from "../helpers/provider";
import { expectNoViolations } from "../helpers/staff";

/**
 * Spec 036b US2 (T040, decision 4), spec 038 US1: the guide from 1024 px. The bar carries Inicio, Beneficios,
 * Extras and Chat and the tab bar goes; «Beneficios» lists in two columns; a business page keeps
 * its discount card in view on the right; the chat opens as a side panel beside a page that stays
 * usable. At 390 px the phone layout and the tab bar stay. All data is fictional.
 */

/** Asunción (UTC−3): no other spec puts houses or businesses in Paraguay. */
const DESKTOP_PLACE: BenefitsPlace = {
  country: "PY",
  timeZone: "America/Asuncion",
  pin: { latitude: -25.2867, longitude: -57.647 },
  zone: { slug: "prueba-e2e-asuncion", name: "Prueba Asunción", prefix: "EPY" },
};

async function guestPage(browser: Browser, width: number, height: number) {
  const context = await browser.newContext({ locale: "es-CR", viewport: { width, height } });
  return context.newPage();
}

const box = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())!;

/**
 * Spec 038 FR-005 to FR-007 (SC-001): on every page the bar is 72 px tall with the house's name and
 * the destinations at the same place, to the pixel; a sub-page's way back is over its title; the
 * language menu opens under its button.
 */
async function expectBarStill(guest: Page, home: string, business: string): Promise<void> {
  clearGuestLimit();
  const places: Record<string, string> = {};
  for (const path of ["", "/arrival", "/emergency", "/benefits", `/benefits/${business}`, "/benefits/points"]) {
    await guest.goto(`${home}${path}`);
    await expect(guest.locator(".topnav").getByRole("button", { name: "Chat" })).toBeVisible();
    await expect(guest.locator(".bar-house")).toBeVisible();
    expect((await box(guest, ".bar-row")).height).toBe(72);
    const at = await guest
      .locator(".topnav-link")
      .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().x).join());
    places[at] = [places[at], path || "home"].filter(Boolean).join(" ");
    const crumb = guest.locator(".crumb");
    if (path === "" || path === "/benefits") await expect(crumb).toHaveCount(0);
    else await expect(crumb).toBeVisible();
    await expect(guest.locator(".bar-back")).toBeHidden();
  }
  expect(Object.keys(places), `the destinations move: ${JSON.stringify(places)}`).toHaveLength(1);
  const language = guest.locator(".bar-lang");
  await language.click();
  // The menu grows into place, so its edge is read once it stops.
  const button = (await language.boundingBox())!;
  await expect
    .poll(async () => {
      const menu = await box(guest, "#lang-menu");
      return Math.abs(menu.x + menu.width - (button.x + button.width));
    })
    .toBeLessThanOrEqual(1);
  expect((await box(guest, "#lang-menu")).y).toBeGreaterThanOrEqual(button.y + button.height);
  await guest.keyboard.press("Escape");
}

test("the guide on a desktop: top bar, two columns, the business page and the chat panel (spec 036b US2)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = `${Date.now() % 1_000_000}`;
  const first = `Soda Escritorio ${tag}`;
  const second = `Comedor Escritorio ${tag}`;
  readyPlace(DESKTOP_PLACE);
  seedBusiness(DESKTOP_PLACE, {
    name: first,
    category: "food",
    discount: 10,
    conditionEs: "En consumo en el local",
  });
  seedBusiness(
    DESKTOP_PLACE,
    { name: second, category: "food", discount: 15, conditionEs: "En todo el menú" },
    800,
  );
  await signIn(page, uniqueEmail("guide-desktop"));
  // 59 characters: the bar cuts it, and the destinations stay (spec 038 edge cases).
  const guide = await publishGuide(page, {
    name: "Casa Escritorio de los Almendros frente al mar de Asunción",
    place: DESKTOP_PLACE,
  });
  const stay = await addStay(page, guide, 0);
  const link = await stayLink(page, guide, stay.id);

  // FR-009: «Español» in the bar from 1200 px and «ES» below it, with room beside the long name.
  const bar = await guestPage(browser, 1200, 900);
  for (const width of [1024, 1199, 1200]) {
    await bar.setViewportSize({ width, height: 900 });
    await bar.goto(link);
    await expect(bar.locator(".bar-lang-name")).toBeVisible({ visible: width >= 1200 });
    await expect(bar.locator(".bar-lang-code")).toBeVisible({ visible: width < 1200 });
    const [house, nav, actions] = [
      await box(bar, ".bar-house"),
      await box(bar, ".topnav"),
      await box(bar, ".bar-actions"),
    ];
    expect(house.x + house.width, `the name at ${width} px`).toBeLessThanOrEqual(nav.x);
    expect(nav.x + nav.width, `the destinations at ${width} px`).toBeLessThanOrEqual(actions.x);
    expect(actions.x + actions.width).toBeLessThanOrEqual(width);
    expect(house.width, `the name's room at ${width} px`).toBeGreaterThan(120);
  }
  await bar.context().close();

  for (const width of [1024, 1440]) {
    const guest = await guestPage(browser, width, 900);
    await guest.goto(link);
    await expect(guest).toHaveURL(/\/es$/);
    // FR-008: the destinations in the bar, the current one marked; no tab bar.
    const top = guest.getByRole("navigation", { name: "Secciones de la guía" });
    await expect(top).toHaveCount(1);
    await expect(top.getByRole("link", { name: "Inicio" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(top.getByRole("button", { name: "Chat" })).toBeVisible();
    await expect(guest.locator("nav.tabbar")).toBeHidden();
    expect((await box(guest, ".bar")).y).toBe(0);
    const home = guest.url();
    for (const locale of ["es", "en"]) {
      await expectBarStill(guest, home.replace(/es$/, locale), businessIdOf(first));
    }
    await guest.goto(home);

    // FR-009: «Beneficios» lists in two columns, in a column wider than the phone's 704 px.
    await top.getByRole("link", { name: /Benefits|Beneficios/ }).click();
    await expect(guest).toHaveURL(/\/benefits$/);
    const cards = guest.locator(".business-card");
    await expect(cards).toHaveCount(2);
    const [left, right] = [(await cards.nth(0).boundingBox())!, (await cards.nth(1).boundingBox())!];
    expect(right.x, "the second card is beside the first").toBeGreaterThan(left.x + left.width);
    expect(Math.abs(right.y - left.y)).toBeLessThan(2);
    expect((await box(guest, "main")).width).toBeGreaterThan(704);
    await expectNoViolations(guest, `Beneficios at ${width} px`);

    // FR-010: the business page in two columns, the discount card kept in view on the right.
    await cards.nth(0).click();
    await expect(guest.getByRole("heading", { name: first, level: 1 })).toBeVisible();
    const side = guest.locator(".business-side");
    const head = await box(guest, ".page-head");
    expect((await side.boundingBox())!.x).toBeGreaterThan(head.x + head.width);
    await guest.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const stuck = (await side.boundingBox())!;
    expect(stuck.y, "the discount card stays under the bar").toBeGreaterThanOrEqual(72);
    expect(stuck.y + stuck.height).toBeLessThanOrEqual(900);
    await expectNoViolations(guest, `a business at ${width} px`);

    // FR-011: the chat beside the page; the page scrolls and takes clicks; Esc and ✕ give focus
    // back to «Chat». A window shorter than this page, so it can scroll.
    const tall = await guest.evaluate(
      () => document.querySelector("main")!.getBoundingClientRect().bottom + window.scrollY,
    );
    await guest.setViewportSize({ width, height: Math.round(Math.max(320, Math.min(560, tall - 160))) });
    await guest.evaluate(() => window.scrollTo(0, 0));
    expect(
      await guest.evaluate(() => document.documentElement.scrollHeight > window.innerHeight),
    ).toBe(true);
    const chat = top.getByRole("button", { name: "Chat" });
    await chat.click();
    const panel = guest.locator("dialog.chat");
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((dialog) => dialog.matches(":modal"))).toBe(false);
    const drawn = (await panel.boundingBox())!;
    expect(drawn.x + drawn.width).toBe(width);
    expect(drawn.y, "the panel starts under the bar").toBeCloseTo(72, 0);
    const main = await box(guest, "main");
    expect(main.x + main.width, "the page is beside the panel").toBeLessThanOrEqual(drawn.x + 1);
    if (width === 1024) expect(drawn.x).toBeGreaterThanOrEqual(600);
    await guest.mouse.move(main.x + 40, 300);
    await guest.mouse.wheel(0, 300);
    await expect.poll(() => guest.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await guest.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(chat).toBeFocused();
    await chat.click();
    await expect(panel).toBeVisible();
    await guest.getByRole("button", { name: "Cerrar el chat" }).click();
    await expect(panel).toBeHidden();
    await expect(chat).toBeFocused();
    // A link in the page beside the open panel still works.
    await chat.click();
    await top.getByRole("link", { name: "Inicio" }).click();
    await expect(guest).toHaveURL(/\/es$/);
    await guest.context().close();
  }

  // FR-014: at 390 px the phone layout and the tab bar stay; the bar has no destinations.
  const phone = await guestPage(browser, 390, 844);
  await phone.goto(link);
  await expect(phone.locator("nav.tabbar")).toBeVisible();
  await expect(phone.locator("nav.topnav")).toBeHidden();
  await expect(phone.locator("nav.tabbar").getByRole("button", { name: "Chat" })).toBeVisible();
  await phone.context().close();
});
