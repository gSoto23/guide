import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import guestEn from "@guidesk/i18n/messages/guest.en.json";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import { createGuestTranslator } from "../src/index.js";
import { MapLinks } from "../src/components/map-links.js";

/** Spec 036b GH-3 (T021, FR-040): the map apps as buttons with spoken names, in a new tab. */
const map = {
  plusCode: "66XPVFC2+22",
  googleUrl: "https://www.google.com/maps/search/?api=1&query=9.6%2C-85.1",
  wazeUrl: "https://waze.com/ul?ll=9.6%2C-85.1&navigate=yes",
  uberUrl: "https://m.uber.com/looking?pickup=my_location",
};
const links = (html: string) => html.match(/<a [^>]*>.*?<\/a>/g) ?? [];

describe("the map buttons (spec 036b FR-040)", () => {
  it("names each button and opens it in a new tab with no referrer", () => {
    const html = renderToStaticMarkup(
      <MapLinks map={map} t={createGuestTranslator("es", guestEs)} />,
    );
    const tags = links(html);
    expect(tags.map((tag) => /aria-label="([^"]+)"/.exec(tag)?.[1])).toEqual([
      "Abrir en Google Maps",
      "Abrir en Waze",
      "Pedir un Uber",
    ]);
    for (const tag of tags) {
      expect(tag).toContain('class="map-link ');
      expect(tag).toContain('target="_blank"');
      expect(tag).toContain('rel="noopener noreferrer"');
    }
    // V2b-3 = B: each shows its mark, an image with an empty text alternative inside the named
    // link; the Google Maps pin and Waze's glyph get the page's tile, Uber's file has its own. No
    // name as text while a mark is in its slot.
    expect(tags.map((tag) => /<img [^>]*class="([^"]+)"/.exec(tag)?.[1])).toEqual([
      "map-mark map-mark-glyph",
      "map-mark map-mark-glyph",
      "map-mark",
    ]);
    for (const tag of tags) {
      expect(tag).toMatch(/<img src="data:image\/svg\+xml;base64,[^"]+" alt=""/);
      expect(tag).not.toContain("map-link-name");
    }
  });

  it("leaves Uber out without its link, and speaks English in English", () => {
    const html = renderToStaticMarkup(
      <MapLinks map={{ ...map, uberUrl: null }} t={createGuestTranslator("en", guestEn)} />,
    );
    expect(links(html).map((tag) => /aria-label="([^"]+)"/.exec(tag)?.[1])).toEqual([
      "Open in Google Maps",
      "Open in Waze",
    ]);
  });
});
