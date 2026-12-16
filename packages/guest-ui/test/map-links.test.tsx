import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import guestEn from "@guidesk/i18n/messages/guest.en.json";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import { createGuestTranslator } from "../src/index.js";
import { MapLinks } from "../src/components/map-links.js";

/** Spec 036b GH-3 (T021, FR-040): the map apps as buttons with logo and name, in a new tab. */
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
      expect(tag).toContain('class="button-secondary map-link ');
      expect(tag).toContain('target="_blank"');
      expect(tag).toContain('rel="noopener noreferrer"');
    }
    // GH-3 (founder, 2026-12-15): each shows its mark, with an empty text alternative, and its name.
    const shown = tags.map((tag) =>
      /<img src="data:image\/svg\+xml;base64,[^"]+" alt=""[^>]*><span>([^<]+)<\/span>/.exec(tag),
    );
    expect(shown.map((match) => match?.[1])).toEqual(["Google Maps", "Waze", "Uber"]);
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
