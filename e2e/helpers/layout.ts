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

/**
 * Spec 039 FR-040: at each computer width the tiles of `list` fill one row or two full rows; a row
 * of four never breaks three and one.
 */
export async function expectFullTileRows(page: Page, list: Locator): Promise<void> {
  for (const width of [1024, 1180, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const rows = await list.locator(":scope > .stat-tile").evaluateAll((tiles) => {
      const counts = new Map<number, number>();
      for (const tile of tiles) {
        const top = Math.round(tile.getBoundingClientRect().top);
        counts.set(top, (counts.get(top) ?? 0) + 1);
      }
      return [...counts.entries()].sort(([a], [b]) => a - b).map(([, count]) => count);
    });
    // Full rows hold the same number of tiles: 4, or 2 + 2, never 3 + 1.
    expect(
      rows.every((count) => count === rows[0]),
      `${width} px: rows ${rows.join(" + ")}`,
    ).toBe(true);
  }
}
