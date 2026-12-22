import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { publishGuide, signIn, uniqueEmail } from "../helpers/guest";
import { createAccess, signInAsAccess } from "../helpers/provider";
import { createBusiness, openAdmin, signInAsStaff } from "../helpers/staff";

/**
 * Feature 017: the desktop layer. Buttons size to their label from 600 px, filters share one row,
 * the workspace menu covers the sidebar, the text editor toolbar is a compact row at every width,
 * option cards have gaps and icons, and phones keep their full-width primary buttons.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  expect(value, "element has a box").not.toBeNull();
  return value!;
}

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

/** The buttons in `scope` drawn as filled (the primary look), by their text. */
/**
 * Spec 041 FR-016 to FR-018: the sidebar's foot keeps «Cerrar sesión» in the window while the
 * menu above it scrolls, at its top and at its end.
 */
async function expectFootInSight(page: Page, frame: string): Promise<void> {
  const signOut = page
    .locator(".side-nav .side-foot")
    .getByRole("button", { name: "Cerrar sesión", exact: true });
  for (const end of ["top", "bottom"] as const) {
    await page
      .locator(".app-header")
      .evaluate((header, to) => header.scrollTo(0, to === "top" ? 0 : header.scrollHeight), end);
    await expect(signOut, `${frame}, menu at its ${end}`).toBeInViewport({ ratio: 1 });
  }
}

async function filledButtons(page: Page, scope: string): Promise<string[]> {
  return page.locator(`${scope} .button`).evaluateAll((buttons) => {
    const probe = document.createElement("a");
    probe.className = "button button-primary";
    document.body.append(probe);
    const filled = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return buttons
      .filter((button) => getComputedStyle(button).backgroundColor === filled)
      .map((button) => button.textContent?.trim() ?? "");
  });
}

test("wide screens get label-sized buttons, toolbars, and icon cards (US1, US3)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("desktop-layout"));
  await page.setViewportSize({ width: 1280, height: 900 });

  // Onboarding has the sign-in frame since spec 041 (FR-006): «Continuar» spans its column, as
  // «Entrar» does, next to the «Lo que sigue» panel.
  await page.goto("/es/onboarding");
  const next = page.getByRole("button", { name: "Continuar" });
  await expect(next).toBeVisible();
  const column = await box(page.locator(".onboarding-form"));
  expect((await box(next)).width).toBeGreaterThan(column.width - 2);
  expect(column.width).toBeLessThan(460);

  // Add property: its two icon cards side by side, the recommended pill no wider than its text
  // (FR-015; spec 032b keeps «A mano» and «Con la plantilla»).
  await page.goto("/es/properties/new");
  const cards = page.locator(".option-card");
  await expect(cards.first()).toBeVisible();
  await expect(cards).toHaveCount(2);
  await expect(cards.first().locator(".option-icon svg")).toHaveCount(1);
  const [first, second] = [await box(cards.nth(0)), await box(cards.nth(1))];
  expect(Math.abs(first.y - second.y)).toBeLessThan(2);
  const pill = page.locator(".option-card .badge:visible").first();
  expect((await box(pill)).width).toBeLessThan(first.width / 2);
  await expectNoViolations(page, "add property at 1280px");
  // Spec 036a FR-033 (M-20): one filled button, on the recommended card; «A mano» on a phone.
  expect(await filledButtons(page, ".option-grid")).toHaveLength(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await filledButtons(page, ".option-grid")).toEqual(["Empezar"]);
  await page.setViewportSize({ width: 1280, height: 900 });

  // The workspace menu paints above the sidebar navigation (FR-008).
  await page.goto("/es/properties");
  await page.locator(".app-header .switcher-current").click();
  const menu = page.locator(".switcher-menu");
  await expect(menu).toBeVisible();
  const area = await box(menu);
  const topmost = await page.evaluate(
    ([x, y]) => Boolean(document.elementFromPoint(x!, y!)?.closest(".switcher-menu")),
    [area.x + area.width / 2, area.y + area.height - 12],
  );
  expect(topmost).toBe(true);

  // «Ajustes» (spec 036a FR-018; founder 2026-12-16): the first section opens with the list of
  // sections on its left, the current one marked; there is nothing to go back to.
  await page.goto("/es/settings");
  const sections = page.getByRole("navigation", { name: "Secciones de Ajustes" });
  await expect(page.getByRole("region", { name: "Asistente", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/es\/settings$/);
  await expect(sections.getByRole("link")).toHaveText([
    "Asistente",
    "Contactos y avisos",
    "Plan",
    "Equipo",
    "Espacio de trabajo",
    "Mi cuenta",
    "Seguridad",
  ]);
  await expect(page.locator(".back-link:visible")).toHaveCount(0);
  await expectNoViolations(page, "settings at 1280px");
  await sections.getByRole("link", { name: "Equipo" }).click();
  await expect(page).toHaveURL(/\/es\/settings\/members$/);
  await expect(sections.getByRole("link", { name: "Equipo" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const team = await box(page.getByRole("region", { name: "Equipo", exact: true }));
  const sidebar = await box(sections);
  expect(team.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width);
  await expectNoViolations(page, "settings members at 1280px");
});

test("the editor toolbar is a compact row and phones keep full-width buttons (US2)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("desktop-editor"));
  const guide = await publishGuide(page);

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/es/properties/${guide.propertyId}/guide`);
    // Spec 032b: the builder's first block, whose text items show the editor.
    await page.locator(".block-link").first().click();
    const toolbar = page.getByRole("toolbar").first();
    await expect(toolbar).toBeVisible();
    const bold = await box(toolbar.getByRole("button", { name: "Negrita" }));
    const italic = await box(toolbar.getByRole("button", { name: "Cursiva" }));
    // FR-009: the format buttons share a row instead of stacking at full width.
    expect(Math.abs(bold.y - italic.y), `toolbar row at ${width}px`).toBeLessThan(2);
    expect(bold.width).toBeLessThan(width / 2);
  }

  // FR-010: option cards in the property form have a gap and the brand accent.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/es/properties/new/blank");
  const choices = page.locator("fieldset .choice");
  await expect(choices.first()).toBeVisible();
  const [spanish, english] = [await box(choices.nth(0)), await box(choices.nth(1))];
  expect(english.y - (spanish.y + spanish.height)).toBeGreaterThanOrEqual(7);
  const accent = await choices
    .first()
    .locator("input")
    .evaluate((input) => getComputedStyle(input).accentColor);
  expect(accent).not.toBe("auto");

  // Phones: a form's primary button still spans the column (FR-024).
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/es/onboarding");
  const next = page.getByRole("button", { name: "Continuar" });
  await expect(next).toBeVisible();
  expect((await box(next)).width).toBeGreaterThan(300);
});

test("admin and the provider panel use the desktop width, not a phone column (staging, 2026-12-15)", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signInAsStaff(page, "wide-staff");
  const businessId = await createBusiness(page, `Soda Ancha ${Date.now() % 1_000_000}`, "food");
  await page.setViewportSize({ width: 1280, height: 900 });

  // A business uses the width (spec 039, drawing 03): its two columns side by side, each wider
  // than the 72 px the detail column was when the 480 px phone column held.
  await openAdmin(page, `/businesses/${businessId}`);
  const columns = page.locator(".business-columns > .business-column");
  await expect(columns).toHaveCount(2);
  await expect(columns.first()).toBeVisible();
  expect((await box(page.getByRole("main"))).width).toBeGreaterThan(900);
  const [left, right] = [await box(columns.nth(0)), await box(columns.nth(1))];
  expect(left.width).toBeGreaterThan(450);
  expect(right.width).toBeGreaterThan(300);
  expect(right.x).toBeGreaterThan(left.x + left.width);

  const owner = uniqueEmail("wide-owner");
  createAccess(businessId, owner, "owner");
  const panel = await (
    await browser.newContext({ locale: "es-CR", viewport: { width: 1280, height: 900 } })
  ).newPage();
  await panel.goto("/es/provider");
  await signInAsAccess(panel, owner);
  await expect(panel).toHaveURL(/\/es\/provider\/welcome$/);
  await panel.getByRole("button", { name: "Empezar a validar" }).click();
  await expect(
    panel.getByRole("heading", { name: "Validar", exact: true, level: 1 }),
  ).toBeVisible();
  expect((await box(panel.getByRole("main"))).width).toBeGreaterThan(700);
});

// Spec 041 FR-016 to FR-018.
test("«Cerrar sesión» stays in sight in every frame, at 1280 × 640 and at 200 % zoom", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signInAsStaff(page, "foot-staff");
  const businessId = await createBusiness(page, `Soda Pie ${Date.now() % 1_000_000}`, "food");
  await page.setViewportSize({ width: 1280, height: 640 });
  await openAdmin(page);
  await expectFootInSight(page, "admin");
  await page.goto("/es/home");
  await expectFootInSight(page, "host");

  // 200 % zoom of the same window is a 640 × 320 view: the phone's «Más» menu scrolls to it.
  await page.setViewportSize({ width: 640, height: 320 });
  await page.getByRole("button", { name: "Más", exact: true }).click();
  const more = page.locator("#more-menu").getByRole("button", { name: "Cerrar sesión" });
  await more.scrollIntoViewIfNeeded();
  await expect(more).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");

  // The business panel: the same foot, and on a phone the person's initials open it.
  const owner = uniqueEmail("foot-owner");
  createAccess(businessId, owner, "owner");
  const panel = await (
    await browser.newContext({ locale: "es-CR", viewport: { width: 1280, height: 640 } })
  ).newPage();
  await panel.goto("/es/provider");
  await signInAsAccess(panel, owner);
  await panel.getByRole("button", { name: "Empezar a validar" }).click();
  await expect(
    panel.getByRole("heading", { name: "Validar", exact: true, level: 1 }),
  ).toBeVisible();
  await expectFootInSight(panel, "business");
  // One business: its name is no button and has no chevron (FR-019).
  await expect(panel.locator(".provider-business-button")).toHaveCount(0);
  await panel.setViewportSize({ width: 390, height: 844 });
  await panel.getByRole("button", { name: "Tu cuenta" }).click();
  await expect(
    panel.locator("#provider-account-menu").getByRole("button", { name: "Cerrar sesión" }),
  ).toBeInViewport({ ratio: 1 });
  await panel.context().close();
});
