import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { ConfirmDialog, confirmQueue, type ConfirmOptions } from "../components/confirm-dialog";

/** Spec 032c T040 (FR-026): the app's confirmation instead of `window.confirm`. */
const REMOVE: ConfirmOptions = {
  title: "¿Quitar «Toallas»?",
  body: "Ya no aparecerá en la guía.",
  action: "Quitar",
  danger: true,
};

describe("useConfirm's queue", () => {
  it("resolves true on the action and false on «Cancelar» or Escape", async () => {
    const shown: (ConfirmOptions | null)[] = [];
    const queue = confirmQueue((options) => shown.push(options));
    const yes = queue.ask(REMOVE);
    expect(shown).toEqual([REMOVE]);
    queue.answer(true);
    await expect(yes).resolves.toBe(true);
    const no = queue.ask(REMOVE);
    queue.answer(false);
    await expect(no).resolves.toBe(false);
    expect(shown.at(-1)).toBeNull();
  });

  it("counts an unanswered question as a no when another one replaces it", async () => {
    const queue = confirmQueue(() => undefined);
    const first = queue.ask(REMOVE);
    const second = queue.ask({ ...REMOVE, title: "¿Restaurar la versión 3?" });
    await expect(first).resolves.toBe(false);
    queue.answer(true);
    await expect(second).resolves.toBe(true);
  });
});

describe("ConfirmDialog", () => {
  it("names the action, offers «Cancelar», and takes the danger tone", () => {
    const html = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "es",
        messages: es,
        timeZone: "America/Costa_Rica",
        children: createElement(ConfirmDialog, { options: REMOVE, onAnswer: () => undefined }),
      }),
    );
    expect(html).toContain('class="modal danger-zone"');
    expect(html).toMatch(/<h2 id="[^"]+" tabindex="-1">¿Quitar «Toallas»\?<\/h2>/);
    expect(html).toContain("<p>Ya no aparecerá en la guía.</p>");
    expect(html).toContain('<button type="button" class="button button-danger">Quitar</button>');
    expect(html).toContain(">Cancelar</button>");
  });
});
