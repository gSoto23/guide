import { expect, type Page } from "@playwright/test";
import { expectNoViolations } from "./staff";
import { expectWholeWords } from "./text";

/** The widths the redesigned host screens are checked at (founder 2026-12-16). */
export const LAYOUT_WIDTHS = [320, 375, 800, 1024, 1280, 1440] as const;

/**
 * The page never scrolls sideways, cuts or breaks a word under `selector`, or fails axe. `allowLong`
 * names words wider than a phone's row, such as an id.
 */
export async function expectFits(
  page: Page,
  where: string,
  { selector = "main", allowLong = [] as string[] } = {},
): Promise<void> {
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways, `${where}: sideways scroll`).toBeLessThanOrEqual(0);
  await expectWholeWords(page, selector, where, allowLong);
  await expectNoViolations(page, where);
}
