import { expect, test, type Page } from "@playwright/test";
import { runSql } from "../helpers/db";
import { addExtra, costaRicaDay, enableRequestChannels, seedRequest } from "../helpers/extras";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { expectFits, LAYOUT_WIDTHS } from "../helpers/layout";
import { drawnPhoto } from "../helpers/photo";

/**
 * Extras' three tabs (spec 032a FR-028 to FR-034, spec 035 FR-031 and FR-036, spec 039 drawings 17
 * to 21) at six widths in both languages: nothing cut, no sideways scroll, no axe violation, and one
 * row per request on desktop. A request was 541 px tall at 1440 px beside the old side column; the
 * height limits keep that from coming back unnoticed. Fictional data.
 */
/**
 * The tallest allowed row or card, by width: a long name, a time and a note included. The row as
 * drawn (spec 039 drawing 17: photo, details, price and two buttons) is about 362 px at 320 px
 * (the long English name takes three lines beside the photo) and 168 px from 1280 px, still one
 * row per request. From 375 px to 800 px the expiry with its hour («Vence mañana, 23:00», as
 * Inicio says it) may go under a long price («₡45 000 c/u»): in CI's font the two need 347 px and
 * the row has 311 px at 375 px, so that row is about 320 px.
 */
const REQUEST_LIMIT: Record<(typeof LAYOUT_WIDTHS)[number], number> = {
  320: 370,
  375: 330,
  800: 330,
  1024: 180,
  1280: 180,
  1440: 180,
};

/**
 * From late December the stays below (today to four days out) end in January, so their dates carry
 * both years («28 dic 2026 – 1 ene 2027») and take one more line from 1024 px in CI's font.
 */
const YEAR_LINE = costaRicaDay(0).slice(0, 4) === costaRicaDay(4).slice(0, 4) ? 0 : 24;

async function heights(page: Page, selector: string): Promise<number[]> {
  return page
    .locator(selector)
    .evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)));
}

test("Extras fits six widths in both languages, with one short row per request", async ({
  page,
}) => {
  test.setTimeout(400_000);
  await signIn(page, uniqueEmail("extras-layout"));
  const guide = await publishGuide(page);
  const other = await publishGuide(page, { name: "Casa Tucán de la Montaña" });
  await enableRequestChannels(page, guide);
  const stay = await addStay(page, guide, 0, 4);
  const otherStay = await addStay(page, other, 0, 4);
  runSql("UPDATE stay SET guest_name = 'Valeria' WHERE id = $1", [stay.id]);
  runSql("UPDATE stay SET guest_name = 'Maximiliano Fernández' WHERE id = $1", [otherStay.id]);
  const cleaning = { es: "Limpieza extra", en: "Extra cleaning" };
  const note = "Por la mañana, si es posible.";
  // Due today: «Vence hoy, 18:54»; the other one, due in 24 hours, «Vence mañana, 18:54»,
  // with the hour too, as Inicio says it.
  seedRequest(guide, stay.id, {
    name: cleaning,
    price: 30,
    date: costaRicaDay(1),
    note,
    expiresIn: 1,
  });
  seedRequest(other, otherStay.id, {
    name: { es: "Traslado al aeropuerto Juan Santamaría", en: "Transfer to the San José airport" },
    price: 45_000,
    currency: "CRC",
    date: costaRicaDay(2),
    // A late time, «22:30», stays whole in its column.
    time: "22:30",
    quantity: 2,
    note,
    channel: "email",
  });
  seedRequest(guide, stay.id, {
    name: cleaning,
    price: 35,
    note,
    status: "declined",
    reason: { code: "other", text: "Esa semana no tenemos personal." },
  });
  seedRequest(guide, stay.id, { name: cleaning, price: 35, status: "confirmed" });
  for (const name of ["Traslado al aeropuerto", "Salida tardía"]) {
    await addExtra(page, guide, { name: { es: name }, price: 85, needsDate: true });
  }

  // One extra with a photo and one without; on a phone the name opens the extra's page.
  await page.goto(`/es/extras/catalog?propertyId=${guide.propertyId}`);
  const photoRow = page.locator(".extra-card").filter({ hasText: "Traslado al aeropuerto" });
  await photoRow.getByRole("link", { name: "Traslado al aeropuerto" }).click();
  await page.locator(".extra-page input[type=file]").setInputFiles({
    name: "traslado.jpg",
    mimeType: "image/jpeg",
    buffer: await drawnPhoto(page),
  });
  await expect(page.locator(".extra-photo-frame img")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/es\/extras\/catalog\?propertyId=/);
  await expect(photoRow.locator("img")).toBeVisible();

  for (const locale of ["es", "en"]) {
    for (const width of LAYOUT_WIDTHS) {
      const where = (tab: string) => `/${locale}${tab} at ${width} px`;
      const wide = width >= 1024;
      await page.setViewportSize({ width, height: wide ? 900 : 812 });
      await page.goto(`/${locale}/extras`);
      await expect(page.locator(".request-row")).toHaveCount(2);
      // The approved request without a day waits until the stay ends.
      await expect(page.locator(".upcoming-row")).toHaveCount(1);
      await expect(page.locator(".requests-month-card dl > div")).toHaveCount(2);
      await expectFits(page, where("/extras"));
      const limit = REQUEST_LIMIT[width] + (wide ? YEAR_LINE : 0);
      for (const height of await heights(page, ".request-row")) {
        expect(height, `${where("/extras")}: a request's height`).toBeLessThanOrEqual(limit);
      }
      await page
        .getByRole("navigation", { name: locale === "es" ? "Secciones de Extras" : "Extras sections" })
        .getByRole("link", { name: locale === "es" ? "Historial" : "History" })
        .click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/extras/history`));
      const answered = page.locator(wide ? ".history-table tbody tr" : ".extras-history-list > li");
      await expect(answered).toHaveCount(2);
      await expect(answered.locator(".badge").first()).toBeVisible();
      await expectFits(page, where("/extras/history"));

      await page.goto(`/${locale}/extras/catalog?propertyId=${guide.propertyId}`);
      const cards = page.locator(".extra-card");
      await expect(cards).toHaveCount(2);
      await expect(page.locator(".tab-count")).toHaveText("2");
      if (wide) {
        // Spec 039 review: the menu's «Extras» counts them too, as drawn.
        await expect(page.locator(".side-item.is-current .nav-count > [aria-hidden]")).toHaveText(
          "2",
        );
      }
      await expectFits(page, where("/extras/catalog"));
      // The extra without a photo shows a tile as big as the photo, so the names stay in line.
      await expect(cards.nth(1).locator("img")).toHaveCount(0);
      const photos = await page.locator(".extra-photo").evaluateAll((boxes) =>
        boxes.map((box) => `${box.clientWidth}×${box.clientHeight}`),
      );
      expect(photos).toEqual([photos[0], photos[0]]);
      // A phone's rows put the names under each other; from 1024 px the cards sit side by side.
      const places = await page
        .locator(".extra-body")
        .evaluateAll((texts, side) =>
          texts.map((text) => Math.round(text.getBoundingClientRect()[side ? "top" : "left"])),
          wide,
        );
      expect(new Set(places).size, `${where("/extras/catalog")}: names in line`).toBe(1);
      if (wide) {
        // Spec 039 review: the price and the «…» end at the card's padding, the same in each card.
        const ends = await cards.evaluateAll((items) =>
          items.map((card) => {
            const right = card.getBoundingClientRect().right;
            const gap = (selector: string) =>
              Math.round(right - card.querySelector(selector)!.getBoundingClientRect().right);
            return [gap(".extra-price"), gap(".row-menu-button")];
          }),
        );
        expect(new Set(ends.flat()).size, `${where("/extras/catalog")}: card ends`).toBe(1);

        // «Así lo ve el huésped» from 1024 px, under «Qué ofreces» until a third column fits; the
        // photo keeps its distance from «Propiedad» (spec 039 review).
        await page.goto(`/${locale}/extras/catalog/new`);
        await expect(page.locator(".extra-offer > select")).toBeVisible();
        await expect(page.locator(".extra-preview")).toBeVisible();
        const space = await page.evaluate(() => {
          const select = document.querySelector(".extra-offer > select")!.getBoundingClientRect();
          const photo = document.querySelector(".extra-photo-frame")!.getBoundingClientRect();
          return photo.top - select.bottom;
        });
        expect(space, `${where("/extras/catalog/new")}: under «Propiedad»`).toBeGreaterThan(8);
        await expectFits(page, where("/extras/catalog/new"));
      }
    }
  }
});
