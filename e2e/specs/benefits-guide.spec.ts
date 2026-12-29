import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import {
  EMPTY_PLACE,
  GUIDE_PLACE,
  readyPlace,
  seedBusiness,
  stayLink,
} from "../helpers/benefits";
import { addStay, propertyLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectNoViolations, expectNoViolationsAtBothSizes } from "../helpers/staff";
import { expectWholeWords } from "../helpers/text";

/**
 * Spec 028 US2 and US3 (T031, T038): Guidesk Benefits in the guest guide. A house in the e2e zone
 * «Prueba Antigua» with a food business and a souvenir shop nearby and a tour 30 km away: the
 * house link alone has no Benefits (spec 040 FR-H09), the stay link shows its stay's code on every
 * phone, an upcoming stay's link shows its own code from the booking; the distance and category
 * chips work without scripts, and the guide
 * keeps the distance for the session; a business shows its code in a sheet, or on a page without
 * scripts; a house in a country with no business has no Benefits. All data is fictional.
 */
const CODE = /^EAG-[0-9A-Z]{4}-[0-9A-Z]{4}$/;
const tabs = (guest: Page) => guest.getByRole("navigation", { name: "Secciones de la guía" });

/** Spec 036b SC-003: no «Benefits», «host» or «email» in a Spanish guide page's text. */
async function expectSpanishWords(guest: Page, where: string) {
  const text = await guest.locator("body").innerText();
  expect(text, where).not.toMatch(/\b(Benefits|hosts?|e-?mails?)\b/i);
}

async function guestPage(
  browser: Browser,
  options: Pick<BrowserContextOptions, "javaScriptEnabled" | "storageState"> = {},
) {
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
  const shared = await stayLink(page, guide, today.id);

  // Spec 040 FR-H09: the house link alone has no Benefits tab, card or page.
  const house = await guestPage(browser);
  await house.goto(await propertyLink(page, guide));
  await expect(house).toHaveURL(/\/es$/);
  await expect(tabs(house).getByRole("link", { name: "Beneficios" })).toHaveCount(0);
  await expect(house.locator("section.code-card")).toHaveCount(0);
  const houseHome = house.url();
  await house.goto(`${houseHome}/benefits`);
  await expect(house).toHaveURL(houseHome);
  await house.context().close();

  // Today's stay link: the home card and the tab, then G4 with the stay's code.
  const guest = await guestPage(browser);
  await guest.goto(shared);
  await expect(guest).toHaveURL(/\/es$/);
  // Spec 036b GH-6: the home shows the same code card as «Beneficios», with the same QR sheet.
  const home = guest.locator("section.code-card");
  await expect(home.locator("#benefits-code")).toBeVisible();
  await expect(home.locator(".benefit-code [translate=no]")).toHaveText(CODE);
  await home.getByRole("link", { name: "QR de descuento" }).click();
  const homeQr = guest.getByRole("dialog", { name: "Tu código Guidesk" });
  await expect(homeQr.getByRole("img", { name: /^Código QR/ })).toBeVisible();
  await homeQr.getByRole("button", { name: "Cerrar" }).click();
  await expect(home.getByRole("link", { name: "Ver comercios con descuento" })).toBeVisible();
  await expectNoViolations(guest, "guide home with the code card, 375 px");
  // FR-038: from 1024 px «Llegada» and the code card sit side by side under the cover.
  await guest.setViewportSize({ width: 1440, height: 900 });
  const arrival = (await guest.locator("details.arrival").boundingBox())!;
  const beside = (await home.boundingBox())!;
  expect(beside.x, "the code card is right of «Llegada»").toBeGreaterThan(
    arrival.x + arrival.width,
  );
  expect(beside.y).toBeLessThan(arrival.y + arrival.height);
  await guest.setViewportSize({ width: 375, height: 812 });
  await tabs(guest).getByRole("link", { name: "Beneficios" }).click();
  await expect(guest).toHaveURL(/\/es\/benefits$/);
  await expect(guest.getByRole("heading", { name: "Tus beneficios Guidesk", level: 1 })).toBeVisible();
  await expectSpanishWords(guest, "Beneficios");
  await expect(guest.getByText("Descuentos en comercios cerca de la casa")).toBeVisible();
  const card = guest.locator("section.benefit-card");
  const code = (await card.locator(".benefit-code [translate=no]").textContent()) ?? "";
  expect(code).toMatch(CODE);
  // V1-09 (variant B): the card is compact; the QR waits in a sheet behind «QR de descuento».
  await expect(card.getByRole("img", { name: "Código QR de tu código Guidesk" })).toHaveCount(0);
  await expect(card.getByText("Tienes 0 puntos")).toBeVisible();
  await card.getByRole("link", { name: "QR de descuento" }).click();
  const qrSheet = guest.getByRole("dialog", { name: "Tu código Guidesk" });
  await expect(qrSheet.getByRole("img", { name: "Código QR de tu código Guidesk" })).toBeVisible();
  await expect(qrSheet.locator(".benefit-code-large [translate=no]")).toHaveText(code);
  await expect(qrSheet.getByText("Muestra tu código QR antes de pagar para recibir el descuento")).toBeVisible();
  await expectNoViolations(guest, "Benefits QR sheet");
  await qrSheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(qrSheet).toBeHidden();
  await expect(guest.getByRole("link", { name: new RegExp(soda) })).toBeVisible();
  await expect(guest.getByRole("link", { name: new RegExp(shop) })).toBeVisible();
  // The tour is 30 km away: not within the first 10 km.
  await expect(guest.getByRole("link", { name: new RegExp(tour) })).toHaveCount(0);
  // The founder's criterion (V1-09): the businesses show on the first screen, above the tab bar,
  // at 390 and 1280 px (spec 036b: from 1024 px there is no tab bar, so above the window's edge).
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await guest.setViewportSize(size);
    await guest.evaluate(() => window.scrollTo(0, 0));
    const first = await guest.locator(".business-card").first().boundingBox();
    const bar = size.width < 1024 ? await tabs(guest).boundingBox() : null;
    expect(first, `first business at ${size.width} px`).not.toBeNull();
    expect(first!.y + first!.height, `first business at ${size.width} px`).toBeLessThanOrEqual(
      bar?.y ?? size.height,
    );
  }
  // Spec 044 (image 5, option A): «Compartir con tu grupo» shares the title's line, so it adds no
  // height above the businesses. Its target is 44 px. The device's font decides the widths, so the
  // button drops its word first, then the title a size, then down to 24 px (CI's Linux font is about
  // a fifth wider than a phone's). The title keeps one line from 390 px; below that it may take two
  // (spec 047, coordinator), breaking between words, never cut and never touching the button.
  const benefits = guest.url();
  for (const [locale, title, name] of [
    ["es", "Tus beneficios Guidesk", "Compartir con tu grupo"],
    ["en", "Your Guidesk Benefits", "Share with your group"],
  ] as const) {
    await guest.goto(benefits.replace(/\/es\/benefits$/, `/${locale}/benefits`));
    const heading = guest.getByRole("heading", { name: title, level: 1 });
    const share = guest.getByRole("button", { name, exact: true });
    for (const width of [320, 360, 390, 1280]) {
      await guest.setViewportSize({ width, height: width < 1024 ? 844 : 800 });
      const at = `${locale}, ${width} px`;
      const lines = width < 390 ? 2 : 1;
      await expect(async () => {
        const h = (await heading.boundingBox())!;
        const b = (await share.boundingBox())!;
        const text = await heading.evaluate((el) => {
          const node = el.firstChild;
          const range = document.createRange();
          const words: number[] = [];
          let right = 0;
          if (node?.nodeType === Node.TEXT_NODE) {
            const value = node.textContent ?? "";
            for (const word of value.matchAll(/\S+/g)) {
              range.setStart(node, word.index);
              range.setEnd(node, word.index + word[0].length);
              const rects = [...range.getClientRects()].filter((r) => r.width > 0);
              words.push(rects.length);
              for (const r of rects) right = Math.max(right, r.right);
            }
          }
          return {
            line: parseFloat(getComputedStyle(el).lineHeight),
            words,
            right,
            cut: el.scrollWidth > el.clientWidth + 1,
          };
        });
        expect(h.height, `${lines === 1 ? "one line" : "two lines at most"} (${at})`).toBeLessThan(
          text.line * (lines + 0.5),
        );
        expect(text.words.length, `the title is one text (${at})`).toBeGreaterThan(1);
        expect(text.words, `breaks between words (${at})`).toEqual(text.words.map(() => 1));
        expect(text.cut, `never cut (${at})`).toBe(false);
        expect(text.right, `clear of the button (${at})`).toBeLessThan(b.x);
        expect(Math.min(b.width, b.height), `a 44 px target (${at})`).toBeGreaterThanOrEqual(44);
        expect(Math.abs(h.y + h.height / 2 - (b.y + b.height / 2)), `on the title's line (${at})`)
          .toBeLessThan(h.height / 2);
        expect(b.x + b.width, `inside the window (${at})`).toBeLessThanOrEqual(width);
      }).toPass({ timeout: 5_000 });
    }
  }
  await guest.goto(benefits);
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
  // Spec 036b FR-017 (G-10): the week in one group and the next change on the house's clock.
  const hours = guest.locator("section[aria-labelledby=business-hours]");
  await expect(hours.locator(".hours li")).toHaveText(["Todos los días 07:00–22:00"]);
  await expect(hours.locator(".hours-next")).toHaveText(
    /^(Abre (hoy|mañana) a las 07:00|Cierra hoy a las 22:00)$/,
  );
  // Spec 038 FR-001, FR-002: the three map apps in the «Dirección» card, with the business's own pin
  // and name and nothing else, in a new tab; the «Cómo llegar» pill is gone.
  const address = guest.locator("section[aria-labelledby=business-address]");
  const uber = address.getByRole("link", { name: "Pedir un Uber" });
  await expect(address.getByRole("link")).toHaveText(["Google Maps", "Waze", "Uber"]);
  const drop = new URL((await uber.getAttribute("href"))!);
  expect([...drop.searchParams.keys()]).toEqual(["pickup", "drop[0]"]);
  expect(JSON.parse(drop.searchParams.get("drop[0]")!).addressLine1).toBe(soda);
  await expect(uber).toHaveAttribute("target", "_blank");
  await expect(guest.getByRole("link", { name: "Cómo llegar" })).toHaveCount(0);
  // SC-003 (decision 6): the Spanish guide says «Beneficios», «anfitrión» and «correo».
  await expectSpanishWords(guest, "a business");
  await expectNoViolationsAtBothSizes(guest, "food business");
  const show = guest.getByRole("link", { name: "Mostrar mi código", exact: true });
  await show.click();
  const sheet = guest.getByRole("dialog", { name: "Tu código Guidesk" });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".benefit-code [translate=no]")).toHaveText(code);
  // Spec 040 FR-A01: the sheet opens with its title focused, not its ✕.
  await expect(sheet.getByRole("heading", { name: "Tu código Guidesk" })).toBeFocused();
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

  // The same stay link on another phone: the same code, and the points.
  const stayGuest = await guestPage(browser);
  await stayGuest.goto(await stayLink(page, guide, today.id));
  await expect(stayGuest).toHaveURL(/\/es$/);
  await tabs(stayGuest).getByRole("link", { name: "Beneficios" }).click();
  await expect(stayGuest.locator("section.benefit-card .benefit-code [translate=no]")).toHaveText(
    code,
  );
  await expect(stayGuest.getByText("Tienes 0 puntos").first()).toBeVisible();
  await stayGuest.context().close();

  // An upcoming stay's link: its own code works from the booking (amended 2026-12-27).
  const early = await guestPage(browser);
  await early.goto(await stayLink(page, guide, later.id));
  await tabs(early).getByRole("link", { name: "Beneficios" }).click();
  const earlyCard = early.locator("section.benefit-card");
  const earlyCode = earlyCard.locator(".benefit-code [translate=no]");
  await expect(earlyCode).toHaveText(/^[A-Z]{2,3}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  await expect(earlyCode).not.toHaveText(code);
  await expect(earlyCard).not.toContainText("durante tu estadía");
  await early.context().close();

  // Spec 036b decision 3: the slider and the chips filter in the page. 25 km has no tour yet, so
  // the empty message offers 50 km; the guide keeps 50 km for the session, so the tab bar's
  // Benefits opens there again.
  const near = await guestPage(browser);
  await near.goto(shared);
  await tabs(near).getByRole("link", { name: "Beneficios" }).click();
  const slider = near.getByRole("slider", { name: "Distancia desde la casa" });
  const value = near.locator("[data-benefits-value]");
  await expect(slider).toHaveAttribute("aria-valuetext", "10 km");
  await expect(value).toHaveText(/^Hasta 10 km · \d+ comercios?$/);
  // FR-003: vertical swipes scroll the page.
  expect(await slider.evaluate((input) => getComputedStyle(input).touchAction)).toBe("pan-y");
  // No reload and no new history entry for an in-page change (FR-005).
  await near.evaluate(() => ((window as unknown as { kept: boolean }).kept = true));
  const entries = await near.evaluate(() => history.length);
  await slider.focus();
  await near.keyboard.press("ArrowRight");
  await expect(near).toHaveURL(/\/benefits\?r=25$/);
  await expect(value).toHaveText(/^Hasta 25 km · \d+ comercios?$/);
  await expect(slider).toBeFocused();
  await near
    .getByRole("navigation", { name: "Categoría" })
    .getByRole("link", { name: "Tours" })
    .click();
  await expect(near).toHaveURL(/\/benefits\?r=25&c=tours$/);
  await expect(near.getByText("No hay comercios de Tours a menos de 25 km de la casa.")).toBeVisible();
  await expect(value).toHaveText("Hasta 25 km · 0 comercios");
  await expectNoViolations(near, "Benefits with nothing that close");
  // FR-006: «Ver hasta 50 km» moves the slider there.
  await near.getByRole("link", { name: "Ver hasta 50 km" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "50 km");
  await expect(near.getByRole("link", { name: new RegExp(tour) })).toContainText(/a 30,\d km/);
  expect(await near.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
  expect(await near.evaluate(() => history.length)).toBe(entries);
  await tabs(near).getByRole("link", { name: "Beneficios" }).click();
  await expect(near).toHaveURL(/\/benefits\?r=50$/);
  await expect(slider).toHaveAttribute("aria-valuetext", "50 km");
  await expect(near.getByRole("link", { name: new RegExp(tour) })).toBeVisible();
  // A tap on a stop's label jumps there.
  await near.locator(".distance-stops a", { hasText: "Todo el país" }).click();
  await expect(near).toHaveURL(/\/benefits\?r=country$/);
  await expect(value).toHaveText(/^Todo el país · \d+ comercios?$/);
  await expect(near.getByRole("link", { name: new RegExp(soda) })).toBeVisible();
  await expectWholeWords(near, "main", "Benefits at 375 px");
  // The stay session goes with the phone: without scripts the stay link can't swap its token.
  const storageState = await near.context().storageState();
  const guideHome = near.url().replace(/\/benefits.*$/, "");
  await near.context().close();

  // Without scripts: the stops and the chips are links, and «Mostrar mi código» opens the code
  // page.
  const plain = await guestPage(browser, { javaScriptEnabled: false, storageState });
  await plain.goto(`${guideHome}/benefits?c=souvenirs`);
  await expect(plain.getByRole("slider")).toHaveCount(0);
  await expect(plain.getByRole("link", { name: "25 km" })).toHaveAttribute(
    "href",
    /\/benefits\?r=25&c=souvenirs$/,
  );
  const chips = plain.getByRole("navigation", { name: "Categoría" });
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
  // axe runs as a script, so the code page is checked in a page that runs them, with the same
  // stay session (spec 040 FR-H09).
  const checked = await guestPage(browser, { storageState });
  await checked.goto(codePage);
  await expect(checked.locator(".benefit-code-large [translate=no]")).toHaveText(code);
  await expectNoViolationsAtBothSizes(checked, "code page");
  await checked.context().close();

  // A country with no business: no tab, no home card, and /benefits goes home (Q12).
  const empty = await publishGuide(page, { name: "Casa Vacía", place: EMPTY_PLACE });
  const emptyStay = await addStay(page, empty, 0);
  const none = await guestPage(browser);
  await none.goto(await stayLink(page, empty, emptyStay.id));
  await expect(none.getByRole("heading", { name: "Casa Vacía", level: 1 })).toBeVisible();
  await expect(tabs(none).getByRole("link", { name: "Beneficios" })).toHaveCount(0);
  await expect(none.locator("section.benefit-card")).toHaveCount(0);
  const homeUrl = none.url();
  await none.goto(`${homeUrl}/benefits`);
  await expect(none).toHaveURL(homeUrl);
  await none.context().close();
});
