import { expect, type Page } from "@playwright/test";

/**
 * Spec 036b FR-039 and SC-007: no visible text under `selector` is cut or broken inside a word.
 * Each word must sit on one line, so its range has exactly one client rect. A word is a run without
 * breakable spaces, so «7:40 p. m.» and «₡6 450» count as one (spec 038 FR-061);
 * and no element may hold content wider than its own box (a cut or a «…»). A word wider than its
 * whole row may wrap anywhere; such words are listed, not failed, when `allowLong` names them.
 * Screen-reader-only text (`.visually-hidden`, or clipped to nothing at some widths) is hidden on
 * purpose, as is the guide's link in Resumen, which is there to be copied, and a scroller
 * (`overflow-x: auto` or `scroll`, such as the category chips of FR-007) shows the rest when
 * scrolled, so none of them counts as cut. `allowCut` selects what may end in «…»: a bar as long as
 * its stay.
 */
export async function expectWholeWords(
  page: Page,
  selector: string,
  where: string,
  allowLong: string[] = [],
  allowCut = "",
): Promise<void> {
  const problems = await page.locator(selector).evaluateAll(
    (roots, [allowed, cut]) => {
      const found: string[] = [];
      const visible = (element: Element) => {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (style.clipPath === "inset(50%)") return false;
        return box.width > 0 && box.height > 0 && style.visibility !== "hidden";
      };
      for (const root of roots) {
        if (!visible(root)) continue;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? "";
          const parent = node.parentElement;
          if (!parent || !visible(parent) || parent.closest("[hidden], .visually-hidden")) continue;
          for (const match of text.matchAll(/(?:\S|\u00a0|\u202f)+/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const lines = new Set(
              [...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)),
            );
            if (lines.size > 1 && !allowed.includes(match[0])) found.push(`broken: ${match[0]}`);
          }
        }
        for (const element of [root, ...root.querySelectorAll("*")]) {
          if (!visible(element) || !(element instanceof HTMLElement)) continue;
          if (element.closest(".visually-hidden, .summary-link")) continue;
          if (cut && element.matches(cut)) continue;
          const style = getComputedStyle(element);
          if (style.overflowX === "visible" && style.textOverflow !== "ellipsis") continue;
          if (["auto", "scroll"].includes(style.overflowX) && style.textOverflow !== "ellipsis") {
            continue;
          }
          if (element.scrollWidth > element.clientWidth + 1 && element.innerText.trim()) {
            found.push(`cut: ${element.innerText.trim().slice(0, 40)}`);
          }
        }
      }
      return found;
    },
    [allowLong, allowCut] as const,
  );
  expect(problems, `${where}: text cut or broken mid-word`).toEqual([]);
}
