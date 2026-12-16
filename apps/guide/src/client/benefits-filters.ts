/**
 * Spec 036b decision 3 (FR-001 to FR-007): «Beneficios» filters in the page. Without the script the
 * five stops and the category chips are links; with it, the native range input shows, a value
 * applies on release, and the list (`?part=list`, the same route) is swapped in place: the scroll
 * position and focus stay, the value line says the new count, and the address changes without a
 * new history entry. Only the latest answer counts; a failed one leaves the list and offers a retry.
 */

const SCOPES = ["10", "25", "50", "100", "country"];

/** The address for a distance or category change: never a page number, never the list part. */
export function filtered(href: string, change: { r?: string; c?: string | null }): string {
  const url = new URL(href, "https://guide.invalid");
  url.searchParams.delete("p");
  url.searchParams.delete("part");
  if (change.r !== undefined) url.searchParams.set("r", change.r);
  if (change.c === null) url.searchParams.delete("c");
  else if (change.c !== undefined) url.searchParams.set("c", change.c);
  return `${url.pathname}${url.search}`;
}

/** The list part's address for a page address. */
export const listPart = (href: string) => `${href}${href.includes("?") ? "&" : "?"}part=list`;

const plain = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * Wires the filters on «Beneficios»; returns a function that shows another view in place (the
 * remembered distance uses it), or null when the page has no slider.
 */
export function wireFilters(remember: () => void): ((href: string) => void) | null {
  const box = document.querySelector<HTMLElement>("[data-benefits-distance]");
  const range = box?.querySelector<HTMLInputElement>("input[type=range]");
  const line = box?.querySelector<HTMLElement>("[data-benefits-value]");
  const section = document.querySelector<HTMLElement>("[data-benefits-list]");
  if (!box || !range || !line || !section) return null;
  const stops = Array.from(box.querySelectorAll<HTMLAnchorElement>("a[data-benefits-scope]"));
  const chips = Array.from(
    section.querySelectorAll<HTMLAnchorElement>("[data-benefits-chips] a[data-benefits-category]"),
  );
  const retry = section.querySelector<HTMLElement>("[data-benefits-retry]");
  const names = (range.dataset.names ?? "").split("|");

  // FR-004: one tab stop. The labels stay as tap targets for the pointer.
  range.hidden = false;
  stops[0]?.closest("ul")?.setAttribute("aria-hidden", "true");
  stops.forEach((stop) => (stop.tabIndex = -1));

  const mark = (links: HTMLAnchorElement[], current: (link: HTMLAnchorElement) => boolean) =>
    links.forEach((link) =>
      current(link)
        ? link.setAttribute("aria-current", "page")
        : link.removeAttribute("aria-current"),
    );
  const point = (index: number) => {
    range.value = String(index);
    range.setAttribute("aria-valuetext", names[index] ?? "");
    mark(stops, (stop) => stop.dataset.benefitsScope === SCOPES[index]);
  };

  let controller: AbortController | null = null;
  let pending = "";
  async function show(next: string): Promise<void> {
    pending = next;
    controller?.abort();
    const mine = new AbortController();
    controller = mine;
    try {
      const response = await fetch(listPart(next), { signal: mine.signal });
      if (!response.ok) throw new Error(String(response.status));
      const parsed = new DOMParser().parseFromString(await response.text(), "text/html");
      const fresh = parsed.querySelector<HTMLElement>("[data-benefits-results]");
      const current = section!.querySelector("[data-benefits-results]");
      if (!fresh || !current) throw new Error("no list");
      current.replaceWith(document.adoptNode(fresh));
      line!.textContent = fresh.dataset.valueLine ?? "";
      if (retry) retry.hidden = true;
      history.replaceState(history.state, "", next);
      remember();
      const url = new URL(next, location.href);
      const r = url.searchParams.get("r") ?? "10";
      const c = url.searchParams.get("c") ?? "";
      point(Math.max(0, SCOPES.indexOf(r)));
      mark(chips, (chip) => (chip.dataset.benefitsCategory ?? "") === c);
      stops.forEach((stop) => (stop.href = filtered(stop.href, { c: c || null })));
      chips.forEach((chip) => (chip.href = filtered(chip.href, { r })));
    } catch {
      if (!mine.signal.aborted && retry) retry.hidden = false;
    }
  }

  range.addEventListener("input", () => point(Number(range.value)));
  range.addEventListener("change", () => {
    void show(filtered(location.href, { r: SCOPES[Number(range.value)] }));
  });
  stops.forEach((stop, index) =>
    stop.addEventListener("click", (event) => {
      if (!plain(event)) return;
      event.preventDefault();
      point(index);
      void show(filtered(location.href, { r: SCOPES[index] }));
    }),
  );
  chips.forEach((chip) =>
    chip.addEventListener("click", (event) => {
      if (!plain(event)) return;
      event.preventDefault();
      void show(filtered(location.href, { c: chip.dataset.benefitsCategory || null }));
    }),
  );
  // FR-006: the empty stop's «Ver hasta …» moves the slider there.
  section.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const next = target?.closest<HTMLAnchorElement>(
      "[data-benefits-results] a[data-benefits-scope]",
    );
    if (!next || !plain(event)) return;
    event.preventDefault();
    const index = SCOPES.indexOf(next.dataset.benefitsScope ?? "");
    point(index);
    range.focus();
    void show(filtered(location.href, { r: SCOPES[index] }));
  });
  retry?.querySelector("button")?.addEventListener("click", () => void show(pending));

  // FR-007: a fade on the chips' right edge while more are off-screen.
  const strip = section.querySelector<HTMLElement>("[data-benefits-chips]");
  if (strip) {
    const more = () =>
      strip.toggleAttribute(
        "data-more",
        strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1,
      );
    strip.addEventListener("scroll", more, { passive: true });
    window.addEventListener("resize", more);
    more();
  }
  return (href: string) => void show(filtered(href, {}));
}
