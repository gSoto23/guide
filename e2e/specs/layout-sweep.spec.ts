import { expect, test, type Page } from "@playwright/test";
import { readyPlace, seedBusiness, stayLink, type BenefitsPlace } from "../helpers/benefits";
import { clearGuestLimit, removeWorkspaces } from "../helpers/db";
import { addExtra } from "../helpers/extras";
import { addStay, publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { businessIdOf } from "../helpers/provider";
import { expectNoViolations, openAdmin, signInAsStaff } from "../helpers/staff";
import { expectWholeWords } from "../helpers/text";

/**
 * Spec 035 (UX V2a) R13: every host and admin page at 390, 1280 and 1440 px keeps the shared
 * rules: at most one filled button in view, no sideways scroll, segmented controls on one line
 * and selects wide enough for their choice. axe checks each page at 390 and 1280 px (T042). Admin
 * pages at 390 px are also saved as screenshots in the run's output for the phone pass (not
 * committed). Spec 036b SC-007 (T068): the guest guide and the public pages at the same widths
 * keep every word whole and never scroll sideways.
 */
const WIDTHS = [390, 1280, 1440] as const;
/** The step form's save button in the guide editor. */
const SAVE_STEP = "Guardar paso";

async function settle(page: Page, route: string): Promise<void> {
  await page.goto(route);
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
}

async function expectSharedRules(page: Page, where: string): Promise<void> {
  const primaries = await page.locator(".button-primary:visible").count();
  expect(primaries, `${where}: filled buttons in view`).toBeLessThanOrEqual(1);

  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways, `${where}: sideways scroll`).toBeLessThanOrEqual(0);

  const wrapped = await page
    .locator("div.segmented:visible")
    .evaluateAll((controls) =>
      controls
        .filter((control) => control.getBoundingClientRect().height >= 44)
        .map((control) => control.textContent?.trim() ?? ""),
    );
  expect(wrapped, `${where}: segmented controls on two lines`).toEqual([]);

  const cut = await page.locator("select:visible").evaluateAll((selects) =>
    (selects as HTMLSelectElement[])
      .filter((select) => {
        const style = getComputedStyle(select);
        const probe = document.createElement("span");
        probe.style.font = style.font;
        probe.style.position = "absolute";
        probe.style.visibility = "hidden";
        probe.style.whiteSpace = "nowrap";
        probe.textContent = select.selectedOptions[0]?.textContent ?? "";
        document.body.append(probe);
        const needed = probe.getBoundingClientRect().width + parseFloat(style.paddingLeft);
        probe.remove();
        return select.getBoundingClientRect().width < needed;
      })
      .map((select) => select.selectedOptions[0]?.textContent ?? select.id),
  );
  expect(cut, `${where}: selects narrower than their choice`).toEqual([]);
}

test("host pages keep the shared layout rules at 390, 1280 and 1440 px", async ({ page }) => {
  test.setTimeout(600_000);
  await signIn(page, uniqueEmail("layout-host"));
  await page.getByRole("button", { name: "Omitir por ahora" }).click();
  const guide = await publishGuide(page);
  await addStay(page, guide, 0, 3);
  const house = `/es/properties/${guide.propertyId}`;
  const routes = [
    "/es/home",
    "/es/properties",
    "/es/properties/new",
    house,
    `${house}/details`,
    `${house}/guide`,
    `${house}/guide/preview`,
    `${house}/guide/versions`,
    `${house}/extras`,
    `${house}/share`,
    `${house}/settings`,
    "/es/calendar",
    "/es/questions",
    "/es/extras",
    "/es/extras/catalog",
    "/es/extras/catalog/new",
    "/es/extras/history",
    "/es/analytics",
    "/es/earnings",
    "/es/settings",
    "/es/settings/assistant",
    "/es/settings/contacts",
    "/es/settings/plan",
    "/es/settings/members",
    "/es/settings/workspace",
    "/es/settings/account",
    "/es/settings/security",
  ];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const route of routes) {
      await settle(page, route);
      await expectSharedRules(page, `${route} at ${width} px`);
      if (width !== 1440) await expectNoViolations(page, `${route} at ${width} px`);
    }
  }

  // Follow-up 6 after #155 (spec 044 FR-D05): a guide with something to publish opens «Bienvenida y
  // check-in» on desktop with its step form ready (spec 032b FR-006); «Publicar» stays the screen's
  // one filled button (spec 035 FR-001, FR-005). A house that was never published is that state at
  // once; on main's CI the guide above reached it when a background job changed its draft after the
  // publish (run 52212476872).
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  const created = await page.request.post(`/api/v1/workspaces/${me.lastWorkspaceId}/properties`, {
    data: {
      name: "Casa Sin Publicar",
      addressLine1: "Calle Ficticia 123",
      city: "Sámara",
      country: "CR",
      timeZone: "America/Costa_Rica",
      pin: { latitude: 9.8818, longitude: -85.5302 },
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 4,
      guideLanguages: ["es", "en"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const draftHouse = ((await created.json()) as { id: string }).id;
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await settle(page, `/es/properties/${draftHouse}/guide`);
    await expect(page.getByRole("button", { name: "Publicar", exact: true })).toHaveClass(
      /button-primary/,
    );
    await expect(page.getByRole("button", { name: SAVE_STEP })).toBeVisible();
    await expectSharedRules(page, `an unpublished guide at ${width} px`);
  }

  // D-04: the month fits a 1280 px window, about 1224 px of viewport, with no sideways scroll in
  // the calendar (staging check on #130).
  for (const width of [1224, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await settle(page, "/es/calendar");
    const overflow = await page
      .locator(".calendar-scroll")
      .evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow, `calendar sideways scroll at ${width} px`).toBeLessThanOrEqual(0);
  }
});

test("onboarding and an account with no workspace keep the shared layout rules", async ({
  page,
}) => {
  test.setTimeout(300_000);
  // Spec 041: onboarding in the sign-in frame, then the same account with no workspace.
  const email = uniqueEmail("layout-sin-espacio");
  await signIn(page, email);
  const sweep = async (routes: string[]) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const route of routes) {
        await settle(page, route);
        await expectSharedRules(page, `${route} at ${width} px`);
        if (width !== 1440) await expectNoViolations(page, `${route} at ${width} px`);
      }
    }
  };
  await sweep(["/es/onboarding"]);
  removeWorkspaces(email);
  await sweep(["/es/home", "/es/settings/account", "/es/settings/security"]);
});

test("admin pages keep the shared layout rules at 390, 1280 and 1440 px", async ({
  page,
  browser,
}) => {
  test.setTimeout(600_000);
  // A host account with a long address, so «Cuentas» lists at least one row on a phone.
  const hostEmail = uniqueEmail("barrido-cuentas-con-un-nombre-largo");
  const host = await browser.newContext({ locale: "es-CR" });
  await signIn(await host.newPage(), hostEmail);
  await host.close();
  await signInAsStaff(page, "layout-admin");
  await openAdmin(page);
  const routes = [
    "/es/admin",
    "/es/admin/businesses",
    "/es/admin/businesses/new",
    "/es/admin/souvenirs",
    "/es/admin/purchases",
    "/es/admin/purchases/invoices",
    "/es/admin/purchases/all",
    "/es/admin/collections",
    "/es/admin/payouts",
    "/es/admin/accounts",
  ];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const route of routes) {
      await settle(page, route);
      await expectSharedRules(page, `${route} at ${width} px`);
      if (width !== 1440) await expectNoViolations(page, `${route} at ${width} px`);
      if (width === 390) {
        const name = route.replaceAll("/", "-").replace(/^-es-/, "");
        await page.screenshot({ path: test.info().outputPath(`${name}-390.png`), fullPage: true });
      }
    }
  }
  // Compras y auditoría: «Mes», «Comercio» and «Código» line up (staging V2a note 3).
  await settle(page, "/es/admin/purchases/all");
  const bar = page.locator(".filter-bar", { has: page.getByLabel("Código", { exact: true }) });
  const tops = await bar
    .locator("select, input[type=text]")
    .evaluateAll((boxes) => boxes.map((box) => Math.round(box.getBoundingClientRect().top)));
  expect(tops).toHaveLength(3);
  expect(new Set(tops).size, "Compras filters on one line").toBe(1);

  // Spec 039 review: «Cuentas» on a 375 px phone fits the screen, and each account's name starts
  // on the left, like the address under it.
  await page.setViewportSize({ width: 375, height: 812 });
  await settle(page, "/es/admin/accounts");
  const account = page.locator(".ledger-rows li").filter({ hasText: hostEmail });
  await expect(account).toBeVisible();
  await expectSharedRules(page, "/es/admin/accounts at 375 px");
  const textLeft = (selector: string) =>
    account.locator(selector).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return Math.round(range.getBoundingClientRect().left);
    });
  expect(await textLeft(".account-open"), "Cuentas: the name starts on the left").toBe(
    await textLeft(".ledger-row-name + .muted"),
  );
  const right = await account.evaluate((row) => row.getBoundingClientRect().right);
  expect(right, "Cuentas: the row fits a 375 px screen").toBeLessThanOrEqual(375);
});

/** Lima (UTC−5): no other spec puts houses or businesses in Peru. */
const SWEEP_PLACE: BenefitsPlace = {
  country: "PE",
  timeZone: "America/Lima",
  pin: { latitude: -12.0464, longitude: -77.0428 },
  zone: { slug: "prueba-e2e-lima", name: "Prueba Lima", prefix: "EPE" },
};

async function expectNoSideways(page: Page, where: string): Promise<void> {
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways, `${where}: sideways scroll`).toBeLessThanOrEqual(0);
}

/**
 * Spec 036b FR-027: once scrolled, a phone's sub-page shows its title between the back link and the
 * controls. Spec 038 FR-005, FR-006: a computer's shows the house's name before the destinations, and
 * the back link in the page. Nothing overlaps, and «Emergencia» stays on the screen.
 */
async function expectBarFits(page: Page, width: number, where: string): Promise<void> {
  const desktop = width >= 1024;
  if (desktop) {
    const crumb = (await page.locator(".crumb").boundingBox())!;
    const title = (await page.locator("h1").first().boundingBox())!;
    expect(crumb.y + crumb.height, `${where}: the back link over the title`).toBeLessThanOrEqual(
      title.y,
    );
  }
  // A short page stays at its large title, so the bar shows none: make every page scroll past it.
  await page.evaluate(() => {
    document.querySelector("main")!.style.minHeight = "200vh";
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const box = async (selector: string) => {
    const part = page.locator(selector).first();
    await expect(part, `${where}: ${selector}`).toBeVisible();
    return (await part.boundingBox())!;
  };
  const title = await box(desktop ? ".bar-house" : ".bar-page");
  const next = await box(desktop ? ".topnav" : ".bar-actions");
  const actions = await box(".bar-actions");
  if (!desktop) {
    const back = await box(".bar-back");
    expect(title.x, `${where}: the title is over the back link`).toBeGreaterThanOrEqual(
      back.x + back.width,
    );
  }
  expect(title.width, `${where}: no room for the title`).toBeGreaterThan(32);
  expect(next.x, `${where}: the title is over what follows it`).toBeGreaterThanOrEqual(
    title.x + title.width,
  );
  expect(
    actions.x + actions.width,
    `${where}: «Emergencia» leaves the screen`,
  ).toBeLessThanOrEqual(width);
}

/**
 * Spec 036b FR-042: below 1024 px the visible pills stand 10 px from the top, at rest and once
 * scrolled, with 8 px between them, and «Emergencia» ends where the page's cards do. Each stays a
 * 44 px target. Spec 038 FR-005: from 1024 px the bar is 72 px tall and still ends with the cards.
 */
async function expectBarSpacing(page: Page, width: number, where: string): Promise<void> {
  for (const top of [0, 600]) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    const bar = await page.evaluate(() => {
      const pill = (selector: string) => {
        const part = document.querySelector(selector)!;
        const box = part.getBoundingClientRect();
        const drawn = getComputedStyle(part, "::before");
        return {
          width: box.width,
          height: box.height,
          top: box.top + parseFloat(drawn.top),
          left: box.left + parseFloat(drawn.left),
          right: box.right - parseFloat(drawn.right),
        };
      };
      const main = document.querySelector("main")!;
      return {
        height: document.querySelector(".bar-row")!.getBoundingClientRect().height,
        lang: pill(".bar-lang"),
        emergency: pill(".bar-emergency"),
        cards: main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight),
      };
    });
    const at = `${where}, scrolled to ${top}`;
    expect(bar.emergency.right, `${at}: «Emergencia» and the cards end together`).toBeCloseTo(
      bar.cards,
      0,
    );
    if (width >= 1024) {
      expect(bar.height, `${at}: the desktop bar`).toBe(72);
      continue;
    }
    expect(bar.emergency.top, `${at}: room over «Emergencia»`).toBe(10);
    expect(bar.lang.top, `${at}: room over the language`).toBe(10);
    expect(bar.emergency.left - bar.lang.right, `${at}: between the pills`).toBeCloseTo(8, 0);
    for (const target of [bar.emergency, bar.lang]) {
      expect(Math.min(target.width, target.height), `${at}: target`).toBeGreaterThanOrEqual(44);
    }
  }
}

test("the guest guide and the public pages keep whole words at 390, 1280 and 1440 px (spec 036b SC-007)", async ({
  page,
  browser,
}) => {
  test.setTimeout(600_000);
  const business = `Soda Barrido ${Date.now() % 1_000_000}`;
  readyPlace(SWEEP_PLACE);
  seedBusiness(SWEEP_PLACE, {
    name: business,
    category: "food",
    discount: 10,
    conditionEs: "En consumo en el local",
  });
  await signIn(page, uniqueEmail("layout-guest"));
  const guide = await publishGuide(page, { name: "Casa Barrido", place: SWEEP_PLACE });
  const extra = await addExtra(page, guide, {
    name: { es: "Traslado privado al aeropuerto de Liberia con una parada" },
    price: 40,
  });
  const stay = await addStay(page, guide, 0);
  const link = await stayLink(page, guide, stay.id);

  const context = await browser.newContext({ locale: "es-CR" });
  const guest = await context.newPage();
  const visitorContext = await browser.newContext({ locale: "es-CR" });
  const visitor = await visitorContext.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  const home = guest.url();
  const block = (await guest.locator("a.tile").first().getAttribute("href"))!;
  const guestRoutes = [
    home,
    `${home}/arrival`,
    new URL(block, home).href,
    `${home}/benefits`,
    `${home}/benefits/${businessIdOf(business)}`,
    `${home}/extras`,
    `${home}/extras/${extra.id}`,
  ];
  const publicRoutes = ["/es", "/es/sign-in", "/es/provider/sign-in", "/es/privacy"];
  for (const width of WIDTHS) {
    await guest.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const route of guestRoutes) {
      await guest.goto(route);
      await expect(guest.locator("h1").first()).toBeAttached();
      const where = `${new URL(route).pathname.split("/").slice(3).join("/") || "home"} at ${width} px`;
      await expectNoSideways(guest, where);
      await expectWholeWords(guest, "main", where);
    }
    await visitor.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const route of publicRoutes) {
      await visitor.goto(route);
      await expect(visitor.locator("h1").first()).toBeVisible();
      await expectNoSideways(visitor, `${route} at ${width} px`);
      await expectWholeWords(visitor, "main", `${route} at ${width} px`);
    }
  }
  clearGuestLimit();
  const subPages = [
    new URL(block, home).href,
    `${home}/extras/${extra.id}`,
    `${home}/emergency`,
    `${home}/benefits/points`,
    `${home}/benefits/redeem`,
  ];
  for (const width of [320, 375, 800, 1024, 1440]) {
    await guest.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await guest.goto(home);
    await expectBarSpacing(guest, width, `home at ${width} px`);
    for (const route of subPages) {
      await guest.goto(route);
      const where = `${new URL(route).pathname.split("/").slice(3).join("/")} at ${width} px`;
      await expect(guest.locator("h1").first(), where).toBeAttached();
      await expectBarSpacing(guest, width, where);
      await expectBarFits(guest, width, where);
    }
  }
  await context.close();
  await visitorContext.close();
});
