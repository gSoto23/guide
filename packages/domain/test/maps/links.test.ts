import { describe, expect, it } from "vitest";
import {
  googleMapsUrl,
  mailtoUrl,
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
