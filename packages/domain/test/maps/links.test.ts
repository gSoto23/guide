import { describe, expect, it } from "vitest";
import {
  googleMapsUrl,
  mailtoUrl,
  mapLinks,
  straightLineKm,
  uberUrl,
  wazeUrl,
  whatsAppUrl,
} from "../../src/maps/links.js";

const pin = { latitude: 9.6297, longitude: -85.1525 };

describe("guide links (spec 026, research R7)", () => {
  it("opens Google Maps and Waze at the pin or searching the address", () => {
    expect(googleMapsUrl(pin)).toBe(
      "https://www.google.com/maps/search/?api=1&query=9.6297%2C-85.1525",
    );
    expect(googleMapsUrl("Cóbano, Puntarenas")).toBe(
      "https://www.google.com/maps/search/?api=1&query=C%C3%B3bano%2C%20Puntarenas",
    );
    expect(wazeUrl(pin)).toBe("https://waze.com/ul?ll=9.6297%2C-85.1525&navigate=yes");
    expect(wazeUrl("Cóbano")).toBe("https://waze.com/ul?q=C%C3%B3bano&navigate=yes");
  });

  it("sends Uber only the coordinates and the house name", () => {
    const url = new URL(uberUrl(pin, "Casa Almendro"));
    expect(url.origin + url.pathname).toBe("https://m.uber.com/looking");
    expect(url.searchParams.get("pickup")).toBe("my_location");
    expect(JSON.parse(url.searchParams.get("drop[0]")!)).toEqual({
      latitude: 9.6297,
      longitude: -85.1525,
      addressLine1: "Casa Almendro",
    });
    expect([...url.searchParams.keys()]).toEqual(["pickup", "drop[0]"]);
  });

  it("links a place by its pin, or by its address without Uber (spec 038 FR-001, FR-002)", () => {
    expect(mapLinks(pin, "Cóbano, Puntarenas", "Soda La Ceiba")).toEqual({
      googleUrl: googleMapsUrl(pin),
      wazeUrl: wazeUrl(pin),
      uberUrl: uberUrl(pin, "Soda La Ceiba"),
    });
    expect(mapLinks(null, "Cóbano, Puntarenas", "Soda La Ceiba")).toEqual({
      googleUrl: googleMapsUrl("Cóbano, Puntarenas"),
      wazeUrl: wazeUrl("Cóbano, Puntarenas"),
      uberUrl: null,
    });
    expect(mapLinks(null, null, "Soda La Ceiba")).toBeNull();
  });

  // The whole URLs, so nothing about the guest or the house can be added unnoticed (AC-SEC-001).
  it("carries only the place, encoded", () => {
    expect(mapLinks(pin, null, `Café & Té "El Ñandú" #1`)).toEqual({
      googleUrl: "https://www.google.com/maps/search/?api=1&query=9.6297%2C-85.1525",
      wazeUrl: "https://waze.com/ul?ll=9.6297%2C-85.1525&navigate=yes",
      uberUrl:
        "https://m.uber.com/looking?pickup=my_location&drop[0]=%7B%22latitude%22%3A9.6297%2C%22longitude%22%3A-85.1525%2C%22addressLine1%22%3A%22Caf%C3%A9%20%26%20T%C3%A9%20%5C%22El%20%C3%91and%C3%BA%5C%22%20%231%22%7D",
    });
    expect(mapLinks(null, "Calle 1 & 2, #3 «La Ñ»", "Soda")!.googleUrl).toBe(
      "https://www.google.com/maps/search/?api=1&query=Calle%201%20%26%202%2C%20%233%20%C2%ABLa%20%C3%91%C2%BB",
    );
  });

  it("builds WhatsApp and email links with the encoded text", () => {
    expect(whatsAppUrl("50688887777", "Hola & gracias")).toBe(
      "https://wa.me/50688887777?text=Hola%20%26%20gracias",
    );
    expect(mailtoUrl("casa@example.com", "Pedido", "Línea 1\nLínea 2")).toBe(
      "mailto:casa@example.com?subject=Pedido&body=L%C3%ADnea%201%0AL%C3%ADnea%202",
    );
  });

  it("rounds straight-line distances as the guide prints them", () => {
    const ebais = { latitude: 9.6551, longitude: -85.0689 };
    expect(straightLineKm(pin, ebais)).toBe(9.6);
    expect(straightLineKm(pin, { latitude: 9.9281, longitude: -84.0907 })).toBe(121);
    expect(straightLineKm(pin, pin)).toBe(0);
  });
});
