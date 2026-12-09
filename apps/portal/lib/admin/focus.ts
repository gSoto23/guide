/**
 * Moves focus to the element marked `data-focus="<key>"` once React has drawn it: back to the
 * button that opened a dialog or form when it closes, or to the form when it opens (spec 027
 * FR-041, WCAG 2.4.3). Where a key marks the table and the stacked rows, the one shown wins.
 */
export function focusSoon(key: string): void {
  requestAnimationFrame(() => {
    const marked = document.querySelectorAll<HTMLElement>(`[data-focus="${CSS.escape(key)}"]`);
    [...marked].find((element) => element.getClientRects().length > 0)?.focus();
  });
}
