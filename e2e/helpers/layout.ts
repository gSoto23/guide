import { expect, type Locator, type Page } from "@playwright/test";
import { expectNoViolations } from "./staff";
import { expectWholeWords } from "./text";

/** The widths the redesigned host screens are checked at (founder 2026-12-16). */
export const LAYOUT_WIDTHS = [320, 375, 800, 1024, 1280, 1440] as const;

/**
 * The page never scrolls sideways, cuts or breaks a word under `selector`, or fails axe. `allowLong`
 * names words wider than a phone's row, such as an id, and `allowCut` what may end in «…».
 */
export async function expectFits(
  page: Page,
  where: string,
  { selector = "main", allowLong = [] as string[], allowCut = "" } = {},
): Promise<void> {
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways, `${where}: sideways scroll`).toBeLessThanOrEqual(0);
  await expectWholeWords(page, selector, where, allowLong, allowCut);
  await expectNoViolations(page, where);
}

/** `expectFits` on a host page in both languages at every width, once `ready` is in view. */
export async function expectFitsEverywhere(
  page: Page,
  path: string,
  ready: Locator,
  options: { allowLong?: string[]; allowCut?: string } = {},
): Promise<void> {
  const before = page.viewportSize()!;
  for (const locale of ["es", "en"]) {
    for (const width of LAYOUT_WIDTHS) {
      await page.setViewportSize({ width, height: width < 1024 ? 800 : 900 });
      await page.goto(`/${locale}${path}`);
      await expect(ready).toBeVisible();
      await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
      await expectFits(page, `/${locale}${path} at ${width} px`, options);
    }
  }
  await page.setViewportSize(before);
}
