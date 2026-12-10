import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WhatsAppGlyph } from "../src/brands/whatsapp.js";
import { WHATSAPP_GLYPH } from "../src/brands/whatsapp-glyph.js";

/** The official file, as the founder downloaded it from Meta's WhatsApp Brand Resource Center. */
const OFFICIAL = readFileSync(
  new URL("../assets/whatsapp/Digital_Glyph_White_RGB_2026.svg", import.meta.url),
  "utf8",
);

/** Every value of one attribute, in document order. */
function attributeValues(svg: string, name: string): string[] {
  const values: string[] = [];
  const marker = ` ${name}="`;
  let at = svg.indexOf(marker);
  while (at !== -1) {
    const start = at + marker.length;
    const end = svg.indexOf('"', start);
    values.push(svg.slice(start, end));
    at = svg.indexOf(marker, end);
  }
  return values;
}

describe("the WhatsApp glyph (spec 026 follow-up; founder, 2026-12-10)", () => {
  it("is Meta's file unchanged: the same viewBox, paths and white fill", () => {
    expect(attributeValues(OFFICIAL, "viewBox")).toEqual([WHATSAPP_GLYPH.viewBox]);
    expect(attributeValues(OFFICIAL, "d")).toEqual([...WHATSAPP_GLYPH.paths]);
    expect(OFFICIAL).toContain(`fill: ${WHATSAPP_GLYPH.fill};`);
  });

  it("holds nothing but shapes: no script, link, handler or external reference", () => {
    const lower = OFFICIAL.toLowerCase();
    for (const unsafe of ["<script", "href", "url(", "<foreignobject", "<image", "<use", "<a "]) {
      expect(lower).not.toContain(unsafe);
    }
    expect(lower).not.toMatch(/\son[a-z]+\s*=/);
  });

  it("draws those paths at 20 px, hidden from assistive technology", () => {
    const html = renderToStaticMarkup(<WhatsAppGlyph />);
    expect(html).toContain('viewBox="0 0 720 720" width="20" height="20"');
    expect(html).toContain('aria-hidden="true" focusable="false" class="whatsapp-glyph"');
    expect(attributeValues(html, "d")).toEqual([...WHATSAPP_GLYPH.paths]);
    expect(attributeValues(html, "fill")).toEqual(["#fff", "#fff"]);
  });
});
