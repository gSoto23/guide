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
    // What is seen is part of the spoken name (WCAG 2.5.3): «Uber» as text until it has a mark.
    expect(tags[2]).toContain('<span class="map-link-name">Uber</span>');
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
