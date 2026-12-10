import { describe, expect, it } from "vitest";
import { LOCATION_OPTIONS, readLocation } from "../lib/provider/location";

/**
 * Spec 029 T034 (C18, FR-017, research R9): no location, no purchase. Denial, unavailability and a
 * timeout each block the button; a reading returns its accuracy in whole metres.
 */
function geolocation(outcome: { coords: Partial<GeolocationCoordinates> } | { code: number }) {
  const seen: PositionOptions[] = [];
  return {
    seen,
    api: {
      getCurrentPosition(
        success: PositionCallback,
        failure?: PositionErrorCallback | null,
        options?: PositionOptions,
      ) {
        seen.push(options ?? {});
        if ("code" in outcome) failure?.({ code: outcome.code } as GeolocationPositionError);
        else success({ coords: outcome.coords } as GeolocationPosition);
      },
    },
  };
}

describe("readLocation", () => {
  it("returns the position and its accuracy, asked with high accuracy within 15 s", async () => {
    const fake = geolocation({ coords: { latitude: 9.93, longitude: -84.08, accuracy: 12.6 } });
    expect(await readLocation(fake.api)).toEqual({
      ok: true,
      latitude: 9.93,
      longitude: -84.08,
      accuracyM: 13,
    });
    expect(fake.seen).toEqual([LOCATION_OPTIONS]);
    expect(LOCATION_OPTIONS).toEqual({
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: 60_000,
    });
  });

  it("maps denied, unavailable and timeout to the blocked reasons", async () => {
    expect(await readLocation(geolocation({ code: 1 }).api)).toEqual({
      ok: false,
      reason: "denied",
    });
    expect(await readLocation(geolocation({ code: 2 }).api)).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(await readLocation(geolocation({ code: 3 }).api)).toEqual({
      ok: false,
      reason: "timeout",
    });
    expect(await readLocation(null)).toEqual({ ok: false, reason: "unavailable" });
  });
});
