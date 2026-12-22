import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { guestLink, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 015: the responsive shell (US1), no cut-off text (US2), icons (US3), the branded sign-in
 * (US4), illustrated empty states (US5), and accessibility. Light theme only (feature 024): a
 * device in dark appearance still gets the light design.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((node) => node.target.join(" ")),
  }));
  expect(summary, `axe violations on ${screen}`).toEqual([]);
}

/** No horizontal page scroll, and no visible text cut by an ellipsis or a hyphen (FR-010, FR-011). */
async function expectNothingCut(page: Page, screen: string) {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) found.push(`page scrolls sideways (${root.scrollWidth})`);
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      if (!element.offsetParent && getComputedStyle(element).position !== "fixed") continue;
      // Names in compact chrome (switcher, account link) end in an ellipsis by design (founder
      // decision 2026-11-23); their full text stays in the tooltip and the accessible name.
      if (element.closest(".truncate-name")) continue;
      const style = getComputedStyle(element);
      const text = element.textContent?.trim().slice(0, 40) ?? "";
      if (!text) continue;
      if (style.textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth) {
        found.push(`ellipsis: ${text}`);
      }
      if (style.hyphens === "auto") found.push(`hyphens: ${text}`);
    }
    return found;
  });
  expect(problems, `cut text on ${screen}`).toEqual([]);
}

test("the shell changes with the width and marks the current page (US1)", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("brand-shell"));

  // Spec 032a FR-001: the bar keeps four columns, Inicio, Propiedades, Calendario (spec 035), Más.
  for (const width of [320, 375, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/es/properties");
    const bar = page.getByRole("navigation", { name: "Guidesk" });
    await expect(bar.getByRole("link", { name: "Propiedades" })).toHaveAttribute("aria-current", "page");
    // The menu with a workspace; «Mi cuenta» and «Seguridad» are the no-workspace list (spec 041).
    await expect(bar.locator(".nav-full a.bottom-item")).toHaveText([
      /Inicio/,
      /Propiedades/,
      /Calendario/,
    ]);
    await expect(bar.getByRole("button", { name: "Más" })).toBeVisible();
    await expect(page.locator(".side-nav")).toBeHidden();
    await expectNothingCut(page, `properties at ${width}px`);
  }

  // More opens the rest and closes with Escape, returning focus (FR-003).
  await page.getByRole("button", { name: "Más" }).click();
  await expect(page.getByRole("link", { name: "Analítica" })).toBeVisible();
  // Spec 031: owners also get Ganancias.
  await expect(page.locator(".more-menu a.more-item")).toHaveText([
    /Preguntas/,
    /Extras/,
    /Ganancias/,
    /Analítica/,
    /Ajustes/,
    // Spec 035 FR-019: the account and sign-out, on the phone too.
    /Mi cuenta/,
  ]);
  await expect(page.locator(".more-menu").getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Analítica" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Más" })).toBeFocused();

  // Wide screens get the sidebar with every destination.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/es/settings/account");
  const side = page.locator(".side-nav");
  await expect(side).toBeVisible();
  await expect(page.locator(".bottom-bar")).toBeHidden();
  await expect(side.getByRole("link", { name: "Ajustes" })).toHaveAttribute("aria-current", "page");
  await expect(side.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current", "page");
  // Spec 032a FR-001: the host menu in its final order.
  await expect(side.locator(".nav-full a.side-item")).toHaveText([
    /Inicio/,
    /Propiedades/,
    /Calendario/,
    /Preguntas/,
    /Extras/,
    /Ganancias/,
    /Analítica/,
    /Ajustes/,
  ]);
  await expectNothingCut(page, "team at 1280px");
});

test("empty states and sign-in carry the brand (US4, US5)", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("brand-empty"));
  await page.goto("/es/extras");
  await expect(page.locator(".empty-state .illustration")).toBeVisible();
  await expectNoViolations(page, "extras empty");

  // Feature 024: the dark appearance setting no longer changes anything; both get the light design.
  for (const scheme of ["light", "dark"] as const) {
    const context = await browser.newContext({
      locale: "es-CR",
      colorScheme: scheme,
      viewport: { width: 1280, height: 800 },
    });
    const visitor = await context.newPage();
    await visitor.goto("/es/sign-in");
    await expect(visitor.getByRole("link", { name: "Guidesk, inicio" })).toBeVisible();
    await expect(visitor.locator("body")).toHaveCSS("background-color", "rgb(242, 242, 247)");
    await expect(visitor.locator("img.brand-logo")).toHaveAttribute("src", "/brand/guidesk-logo.svg");
    await expect(visitor.locator(".auth-brand-panel")).toContainText(
      "Tu casa, siempre lista para responder.",
    );
    await expect(visitor.getByRole("button", { name: "Continuar con Google" }).locator("img")).toHaveAttribute(
      "src",
      "/brand/google-g.svg",
    );
    await expectNoViolations(visitor, `sign-in (${scheme})`);
    await visitor.setViewportSize({ width: 375, height: 667 });
    await expect(visitor.locator(".auth-brand-panel")).toBeHidden();
    await expect(visitor.getByRole("button", { name: "Enviarme un código" })).toBeInViewport();
    await context.close();
  }
});

test("guide tiles keep every title whole at 320 and 360 px, with icons, light in dark appearance (023, 024, 026)", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("brand-guide"));
  const guide = await publishGuide(page);
  // Spec 040 FR-H05: the tiles are a stay's.
  const link = await guestLink(page, guide);

  // A phone in dark appearance still gets the light guide (feature 024).
  const context = await browser.newContext({
    locale: "es-CR",
    colorScheme: "dark",
    viewport: { width: 320, height: 700 },
  });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest).toHaveURL(/\/es$/);
  await expect(guest.locator("body")).toHaveCSS("background-color", "rgb(242, 242, 247)");
  await expect(guest.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#F2F2F7");
  // Spec 026: the home lists the blocks as tiles, each with its icon (no photo in this guide).
  const tiles = guest.locator("#blocks-title + .tiles a.tile");
  await expect(tiles.first()).toBeVisible();
  const count = await tiles.count();
  for (let index = 0; index < count; index += 1) {
    await expect(tiles.nth(index).locator(".tile-icon svg.icon")).toHaveCount(1);
  }
  // No word of a title is split across lines: one column below 375 px, two from 375 px with
  // 13 px titles up to 479 px. CI's Linux fonts are the reference (wider than SF and Roboto).
  for (const width of [320, 360, 375, 390]) {
    await guest.setViewportSize({ width, height: 700 });
    // Every text node of a title: a hyphenated word sits in its own span (#104 audit B2).
    const split = await guest.locator(".tile-title").evaluateAll((titles) =>
      titles.flatMap((title) => {
        const texts: Text[] = [];
        const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
        return texts.flatMap((text) =>
          [...(text.textContent ?? "").matchAll(/\S+/g)]
            .filter((word) => {
              const range = document.createRange();
              range.setStart(text, word.index);
              range.setEnd(text, word.index + word[0].length);
              const lines = new Set(
                [...range.getClientRects()].map((rect) => Math.round(rect.top)),
              );
              return lines.size > 1;
            })
            .map((word) => word[0]),
        );
      }),
    );
    expect(split, `split words at ${width} px`).toEqual([]);
    await expectNothingCut(guest, `guide home at ${width}px`);
  }
  await expect(guest.locator('meta[property="og:title"]')).toHaveAttribute("content", "Casa Colibrí");
  await expectNoViolations(guest, "guide home");
  await context.close();
});
