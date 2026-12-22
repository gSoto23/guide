import { expect, test, type Page } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail, type PublishedGuide } from "../helpers/guest";
import { runSql } from "../helpers/db";
import { expectNoViolations } from "../helpers/staff";

/**
 * Spec 036a US1 and US2: the month fits on a desktop, the month bar's arrows hold still whatever
 * the month's name, and on a phone the list shows arrivals and departures only, opening at today
 * with its filters in a sheet. Spec 040 item 16: the platform's mark on every stay, with its name
 * as text, and one house's month as one bar per week. All data is fictional.
 */

/** A date in the property's calendar (≈ UTC−6), `months` from this month, on day `day`. */
function dateIn(months: number, day: number): string {
  const now = new Date(Date.now() - 6 * 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, day))
    .toISOString()
    .slice(0, 10);
}

function today(): string {
  return new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10);
}

function daysThisMonth(): number {
  return Number(dateIn(1, 0).slice(8, 10));
}

async function addStay(
  page: Page,
  guide: PublishedGuide,
  body: { checkInDate: string; checkoutDate: string; guestName?: string; guestCount?: number },
): Promise<{ id: string }> {
  const response = await page.request.post(`${guide.base}/stays`, {
    data: { channel: "Directo", ...body },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as { id: string };
}

/**
 * Every bar with marks shows one inside its own box: the marks at its right, the first mark after
 * the name's first letters on a short bar, a dot on the shortest (founder, staging 2026-12-15).
 */
async function expectMarksShown(page: Page, where: string): Promise<void> {
  const bars = await page.locator(".calendar-bar-marked").evaluateAll((elements) =>
    elements.map((bar) => {
      const box = bar.getBoundingClientRect();
      const shown = [...bar.querySelectorAll(".calendar-mark, .calendar-dot")].some((mark) => {
        const rect = mark.getBoundingClientRect();
        return (
          rect.width > 0 && rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5
        );
      });
      return { name: bar.getAttribute("aria-label") ?? "", width: Math.round(box.width), shown };
    }),
  );
  expect(bars.length, `${where}: bars with marks`).toBeGreaterThanOrEqual(2);
  expect(
    bars.filter((bar) => !bar.shown),
    `${where}: bars whose marks are cut`,
  ).toEqual([]);
}

/**
 * Every bar shows its platform's mark whole, and a one-night bar has it centered rather than
 * showing nothing or only the marks' dot (spec 041 FR-021, coordinator's review of 2026-12-22).
 */
async function expectPlatformMarks(page: Page, where: string): Promise<void> {
  const bars = await page.locator(".calendar-timeline .calendar-bar").evaluateAll((elements) =>
    elements.map((bar) => {
      const box = bar.getBoundingClientRect();
      const mark = bar.querySelector(".platform-mark")!.getBoundingClientRect();
      return {
        name: (bar.getAttribute("aria-label") ?? "").slice(0, 30),
        bar: Math.round(box.width),
        mark: Math.round(mark.width),
        inside: mark.left >= box.left - 0.5 && mark.right <= box.right + 0.5,
        offCenter: Math.abs(mark.left + mark.width / 2 - (box.left + box.width / 2)),
      };
    }),
  );
  expect(bars.length, `${where}: bars`).toBeGreaterThanOrEqual(3);
  expect(
    bars.filter((bar) => bar.mark < 12 || !bar.inside),
    `${where}: bars without their platform's mark`,
  ).toEqual([]);
  expect(
    bars.filter((bar) => bar.bar < 40 && bar.offCenter > 1),
    `${where}: one-night bars with the mark off center`,
  ).toEqual([]);
}

/**
 * No bar shows a name cut to one or two letters («C(», «Is»): it shows about three or leaves the
 * name out, which its details and accessible name still give (spec 041 FR-021).
 */
async function expectNoStubNames(page: Page, where: string): Promise<void> {
  const widths = await page
    .locator(".calendar-timeline .calendar-name, .calendar-grid .calendar-name")
    .evaluateAll((elements) =>
      elements.map((element) => Math.round(element.getBoundingClientRect().width)),
    );
  expect(widths.length, `${where}: names`).toBeGreaterThan(0);
  expect(
    widths.filter((width) => width > 0 && width < 40),
    `${where}: names cut to a letter or two`,
  ).toEqual([]);
}

async function openCalendar(page: Page, locale = "es"): Promise<void> {
  await page.goto(`/${locale}/calendar`);
  await expect(page.locator(".skeleton")).toHaveCount(0);
}

/** The left edges of ‹ and ›, month after month, must never change (founder, 2026-12-15). */
async function arrowPositions(page: Page, next: string, previous: string): Promise<string[]> {
  const seen = new Set<string>();
  for (let step = 0; step < 12; step += 1) {
    const left = await page.getByRole("button", { name: previous }).boundingBox();
    const right = await page.getByRole("button", { name: next }).boundingBox();
    seen.add(`${left?.x}/${right?.x}`);
    await page.getByRole("button", { name: next }).click();
  }
  return [...seen];
}

test("the month fits on a desktop, with details, a legend and a still month bar", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("calendar-desk"));
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  const guide = await publishGuide(page, { name: "Casa Calendario" });
  const last = daysThisMonth();
  await addStay(page, guide, {
    checkInDate: dateIn(0, 1),
    checkoutDate: dateIn(0, 2),
    guestName: "Isabella Montenegro Valverde",
    guestCount: 4,
  });
  const tomas = await addStay(page, guide, {
    checkInDate: dateIn(0, last),
    checkoutDate: dateIn(1, 1),
    guestName: "Tomás Ureña",
  });
  const mateo = await addStay(page, guide, {
    checkInDate: dateIn(0, 10),
    checkoutDate: dateIn(0, 13),
    guestName: "Mateo Quesada Solís",
    guestCount: 1,
  });
  // Their guests opened the guide (whatever today's date), so the bars carry «Abrió el enlace»
  // (✓): a three-night bar and the one-day bar cut at the month's end.
  runSql(`UPDATE stay SET guide_opened_at = now() WHERE id = ANY($1::uuid[])`, [
    [mateo.id, tomas.id],
  ]);

  for (const width of [1224, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await openCalendar(page);
    await expectMarksShown(page, `${width} px`);
    await expectNoStubNames(page, `${width} px`);
    await expectPlatformMarks(page, `${width} px`);
    const box = page.locator(".calendar-scroll");
    const sideways = await box.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(sideways, `sideways scroll at ${width} px`).toBeLessThanOrEqual(0);
    await expect(page.locator(".calendar-head .calendar-day")).toHaveCount(last);
    const lastDay = await page.locator(".calendar-head .calendar-day").last().boundingBox();
    const boxEdge = await box.boundingBox();
    expect(lastDay!.x + lastDay!.width).toBeLessThanOrEqual(boxEdge!.x + boxEdge!.width);
    expect(lastDay!.width).toBeGreaterThanOrEqual(24);
  }

  // A one-night stay: one line, its name cut with «…» or left out when the bar has no room for
  // about three letters (spec 041 FR-021); the details on hover and on focus.
  const short = page.getByRole("link", { name: /Isabella Montenegro Valverde/ });
  const cut = await short.evaluate((element) => {
    const name = element.querySelector<HTMLElement>(".calendar-name")!;
    return {
      width: name.getBoundingClientRect().width,
      ellipsis: getComputedStyle(name).textOverflow,
      lines: Math.round(element.getBoundingClientRect().height),
    };
  });
  expect(cut.width === 0 || cut.width >= 40, `name ${cut.width} px wide`).toBe(true);
  expect(cut.ellipsis).toBe("ellipsis");
  expect(cut.lines).toBeLessThan(44);
  // Its name starts with the text it shows (WCAG 2.5.3, audit of #130).
  await expect(short).toHaveAccessibleName(/^Isabella Montenegro Valverde · 4 huéspedes, Casa/);
  await short.hover();
  const tip = page.locator(".calendar-tip");
  await expect(tip).toContainText("Isabella Montenegro Valverde");
  await expect(tip).toContainText("4 huéspedes · Directo");
  // The pointer can move onto the details and they stay (WCAG 1.4.13, audit of #130).
  const tipBox = await tip.boundingBox();
  await page.mouse.move(tipBox!.x + tipBox!.width / 2, tipBox!.y + tipBox!.height / 2, {
    steps: 5,
  });
  await page.waitForTimeout(400);
  await expect(tip).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.locator(".calendar-tip")).toHaveCount(0);
  await short.focus();
  await expect(page.locator(".calendar-tip")).toContainText("Casa Calendario");
  await page.keyboard.press("Escape");
  await expect(page.locator(".calendar-tip")).toHaveCount(0);

  const legend = page.getByRole("list", { name: "Marcas" });
  await expect(legend.getByRole("listitem")).toHaveText([
    /Abrió el enlace/,
    /Extras por aprobar/,
    /Extras aprobados/,
    /Puede ser un bloqueo/,
    /Cancelada/,
  ]);
  await expect(
    page.getByRole("list", { name: "Plataformas" }).getByRole("listitem"),
  ).toHaveText(["Airbnb", "Booking.com", "Vrbo, directas y otros canales"]);

  // The toolbar's controls share one bottom line at 1440 px.
  const bottoms = await page
    .locator(".calendar-toolbar > .month-bar, .calendar-toolbar select, .calendar-check")
    .evaluateAll((elements) =>
      elements.map((element) => Math.round(element.getBoundingClientRect().bottom)),
    );
  expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(2);
  await expectNoViolations(page, "calendar at 1440 px");

  // «Hoy» keeps its slot on the current month and brings it back from another.
  const title = await page.locator(".calendar-month").textContent();
  const todayLink = page.getByRole("button", { name: "Hoy" });
  await expect(todayLink).toBeHidden();
  expect(await arrowPositions(page, "Mes siguiente", "Mes anterior")).toHaveLength(1);
  await expect(todayLink).toBeVisible();
  await todayLink.click();
  await expect(page.locator(".calendar-month")).toHaveText(title ?? "");

  await page.setViewportSize({ width: 1280, height: 900 });
  expect(await arrowPositions(page, "Mes siguiente", "Mes anterior")).toHaveLength(1);
  await expectNoViolations(page, "calendar at 1280 px");
  await openCalendar(page, "en");
  expect(await arrowPositions(page, "Next month", "Previous month")).toHaveLength(1);

  // Between 768 and 1279 px the timeline scrolls in its own box; the house column stays.
  await page.setViewportSize({ width: 1024, height: 800 });
  await openCalendar(page);
  const scroll = page.locator(".calendar-scroll");
  expect(await scroll.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  const house = page.locator(".calendar-row:not(.calendar-head) .calendar-prop").first();
  const before = await house.boundingBox();
  await scroll.evaluate((element) => element.scrollBy({ left: 300 }));
  const after = await house.boundingBox();
  expect(after!.x).toBe(before!.x);

  // One house shows the month: each stay is one bar per week it covers, its platform's mark
  // first and its name as shown, the platform's name in the bar's name (spec 040 item 16).
  await page.getByLabel("Propiedad").selectOption({ label: "Casa Calendario" });
  const grid = page.locator(".calendar-grid");
  const isabella = grid.getByRole("link", { name: /^Isabella Montenegro Valverde/ });
  await expect(isabella).toHaveText(/^Isabella Montenegro Valverde · 4 huéspedes/);
  await expect(isabella).toHaveAccessibleName(
    /^Isabella Montenegro Valverde · 4 huéspedes, Casa Calendario .*, Directo$/,
  );
  await expect(isabella.locator(".platform-mark")).toHaveCount(1);
  const lead = (new Date(`${dateIn(0, 1)}T12:00:00Z`).getUTCDay() + 6) % 7;
  const weeks = new Set([10, 11, 12].map((night) => Math.floor((lead + night - 1) / 7)));
  await expect(grid.getByRole("link", { name: /^Mateo Quesada Solís/ })).toHaveCount(weeks.size);
  await expectMarksShown(page, "one house's month");
  await expectNoStubNames(page, "one house's month");
  await expectNoViolations(page, "one house's month at 1024 px");
});

test("a phone lists arrivals and departures, opens at today, and keeps filters in a sheet", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, uniqueEmail("calendar-phone"));
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  const guide = await publishGuide(page, { name: "Casa Agenda" });
  // Next month, fully known: a five-night stay, a stay that starts the day it ends, and one that
  // covers the whole month.
  await addStay(page, guide, {
    checkInDate: dateIn(1, 10),
    checkoutDate: dateIn(1, 15),
    guestName: "Lucía Mora",
  });
  await addStay(page, guide, {
    checkInDate: dateIn(1, 15),
    checkoutDate: dateIn(1, 17),
    guestName: "Pedro Solís",
  });
  await addStay(page, guide, {
    checkInDate: dateIn(0, 20),
    checkoutDate: dateIn(2, 1),
    guestName: "Ana Quesada",
  });
  const tomorrow = new Date(`${today()}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  await addStay(page, guide, {
    checkInDate: today(),
    checkoutDate: tomorrow.toISOString().slice(0, 10),
  });

  await openCalendar(page);
  // Only the month bar and «Filtros» above the list; today right under them.
  await expect(page.locator(".calendar-toolbar select")).toHaveCount(0);
  const toolbar = await page.locator(".calendar-toolbar").boundingBox();
  const first = await page.locator(`.calendar-agenda > li[data-date="${today()}"]`).boundingBox();
  expect(first!.y).toBeGreaterThanOrEqual(toolbar!.y + toolbar!.height - 1);
  expect(first!.y).toBeLessThan(844);
  await expectNoViolations(page, "calendar at 390 px");

  await page.getByRole("button", { name: "Mes siguiente" }).click();
  const on = (day: number) => page.locator(`.calendar-agenda > li[data-date="${dateIn(1, day)}"]`);
  await expect(on(1)).toContainText("En casa");
  await expect(on(1)).toContainText("Ana Quesada");
  await expect(on(10).locator(".calendar-agenda-kind")).toHaveText(["Llega"]);
  await expect(on(10)).toContainText("Lucía Mora");
  // The platform's mark, then the platform and the house as text (spec 040 item 16).
  await expect(on(10).locator(".calendar-entry .platform-mark")).toHaveCount(1);
  await expect(on(10).locator(".calendar-entry-sub")).toHaveText(["Directo · Casa Agenda"]);
  await expect(on(12)).toHaveCount(0);
  await expect(on(15).locator(".calendar-agenda-kind")).toHaveText(["Sale", "Llega"]);
  await expect(on(17).locator(".calendar-agenda-kind")).toHaveText(["Sale"]);
  const heights = await page
    .locator(".calendar-entry")
    .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);

  await page.getByRole("button", { name: "Filtros" }).click();
  const sheet = page.getByRole("dialog", { name: "Filtros" });
  await sheet.getByLabel("Propiedad").selectOption({ label: "Casa Agenda" });
  await expectNoViolations(page, "calendar filters sheet at 390 px");
  await sheet.getByRole("button", { name: "Listo" }).click();
  await expect(page.getByRole("button", { name: "Filtros · 1" })).toBeVisible();
});

test("a saved house filter is the workspace's own, and drops when its house is gone", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("calendar-filter"));
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  const kept = await publishGuide(page, { name: "Casa Queda" });
  const gone = await publishGuide(page, { name: "Casa Se Va" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openCalendar(page);
  const filter = page.getByLabel("Propiedad");
  await filter.selectOption({ label: "Casa Se Va" });
  await expect(filter).toHaveValue(gone.propertyId);

  // Spec 041 FR-020, a workspace switch: the other workspace starts with every house, not with
  // a house it cannot see.
  const other = await page.request.post("/api/v1/workspaces", { data: { name: "Otro espacio" } });
  expect(other.ok(), await other.text()).toBe(true);
  const { id: otherId } = (await other.json()) as { id: string };
  const otherHouse = await page.request.post(`/api/v1/workspaces/${otherId}/properties`, {
    data: {
      name: "Casa del Otro",
      addressLine1: "Calle Ficticia 9",
      city: "Sámara",
      country: "CR",
      timeZone: "America/Costa_Rica",
      pin: { latitude: 9.88, longitude: -85.53 },
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 2,
      guideLanguages: ["es"],
    },
  });
  expect(otherHouse.ok(), await otherHouse.text()).toBe(true);
  const switched = await page.request.put("/api/v1/me/current-workspace", {
    data: { workspaceId: otherId },
  });
  expect(switched.ok(), await switched.text()).toBe(true);
  await openCalendar(page);
  await expect(filter).toHaveValue("");
  await expect(page.getByText("Todavía no tienes propiedades.")).toHaveCount(0);
  await expect(page.locator(".calendar-prop", { hasText: "Casa del Otro" })).toBeVisible();

  // Back in the first workspace its own filter still holds.
  const back = await page.request.put("/api/v1/me/current-workspace", {
    data: { workspaceId: kept.workspaceId },
  });
  expect(back.ok(), await back.text()).toBe(true);
  await openCalendar(page);
  await expect(filter).toHaveValue(gone.propertyId);

  // The filtered house is removed: the filter drops and every house shows again.
  runSql(
    `UPDATE property SET status = 'removed', removed_at = now(),
       purge_after = now() + interval '30 days' WHERE id = $1`,
    [gone.propertyId],
  );
  await openCalendar(page);
  await expect(filter).toHaveValue("");
  await expect(page.getByText("Todavía no tienes propiedades.")).toHaveCount(0);
  await expect(page.locator(".calendar-prop", { hasText: "Casa Queda" })).toBeVisible();
  // And the choice is saved: a reload keeps every house.
  await openCalendar(page);
  await expect(filter).toHaveValue("");
});
