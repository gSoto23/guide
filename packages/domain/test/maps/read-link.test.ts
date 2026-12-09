import { describe, expect, it } from "vitest";
import { isShortMapLink, readMapLink } from "../../src/maps/read-link.js";

describe("readMapLink (spec 026, research R9)", () => {
  it("reads plain coordinates with a comma or a space", () => {
    expect(readMapLink("9.93, -84.08")).toEqual({
      latitude: 9.93,
      longitude: -84.08,
      source: "coordinates",
    });
    expect(readMapLink(" 9.93 -84.08 ")?.longitude).toBe(-84.08);
    expect(readMapLink("95, 10")).toBeNull();
    expect(readMapLink("0,0")).toBeNull();
  });

  it("prefers a Google place's pin over the map's center", () => {
    const link =
      "https://www.google.com/maps/place/Casa/@9.6300,-85.1500,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d9.6297!4d-85.1525";
    expect(readMapLink(link)).toEqual({ latitude: 9.6297, longitude: -85.1525, source: "google" });
  });

  it("reads Google search queries and the map's center", () => {
    expect(
      readMapLink("https://www.google.com/maps/search/?api=1&query=9.6297%2C-85.1525"),
    ).toEqual({ latitude: 9.6297, longitude: -85.1525, source: "google" });
    expect(readMapLink("https://maps.google.co.cr/?q=9.6297,-85.1525")?.latitude).toBe(9.6297);
    expect(readMapLink("https://www.google.com/maps/@9.63,-85.15,15z")?.longitude).toBe(-85.15);
  });

  it("reads Waze links", () => {
    expect(readMapLink("https://waze.com/ul?ll=9.6297%2C-85.1525&navigate=yes")).toEqual({
      latitude: 9.6297,
      longitude: -85.1525,
      source: "waze",
    });
    expect(readMapLink("https://www.waze.com/live-map/directions?latlng=9.62,-85.15")?.source).toBe(
      "waze",
    );
  });

  it("does not understand other hosts, http, or links without coordinates", () => {
    expect(readMapLink("https://evil.example/maps/@9.63,-85.15,15z")).toBeNull();
    expect(readMapLink("http://www.google.com/maps/@9.63,-85.15,15z")).toBeNull();
    expect(readMapLink("https://www.google.com/maps/place/Casa")).toBeNull();
    expect(readMapLink("la casa verde")).toBeNull();
    // Audit S1: a malformed escape is not understood, never a thrown URIError.
    expect(readMapLink("https://www.google.com/maps/place/Casa%E0%A4%A/@9.9,-84.1,14z")).toBeNull();
  });

  it("recognizes only Google's short map links", () => {
    expect(isShortMapLink("https://maps.app.goo.gl/AbC123")).toBe(true);
    expect(isShortMapLink("https://goo.gl/maps/AbC123")).toBe(true);
    expect(isShortMapLink("https://goo.gl/other")).toBe(false);
    expect(isShortMapLink("http://maps.app.goo.gl/AbC123")).toBe(false);
    expect(isShortMapLink("https://maps.app.goo.gl:8443/AbC123")).toBe(false);
    expect(isShortMapLink("https://user@maps.app.goo.gl/AbC123")).toBe(false);
    expect(isShortMapLink("https://bit.ly/abc")).toBe(false);
  });
});
