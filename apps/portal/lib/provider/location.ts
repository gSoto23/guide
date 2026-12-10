/**
 * The phone's location for a purchase (spec 029 C18, FR-017, research R9): high accuracy, 15 s at
 * most, a reading up to a minute old is fine. No location, no purchase: denial, unavailability and
 * a timeout all block «Registrar compra» and show how to turn it on.
 */
export type LocationReading =
  | { ok: true; latitude: number; longitude: number; accuracyM: number }
  | { ok: false; reason: "denied" | "unavailable" | "timeout" };

export const LOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 60_000,
};

type Geolocation = Pick<globalThis.Geolocation, "getCurrentPosition">;

function browserGeolocation(): Geolocation | null {
  return typeof navigator !== "undefined" && "geolocation" in navigator
    ? navigator.geolocation
    : null;
}

export function readLocation(
  geolocation: Geolocation | null = browserGeolocation(),
): Promise<LocationReading> {
  return new Promise((resolve) => {
    if (!geolocation) {
      resolve({ ok: false, reason: "unavailable" });
      return;
    }
    geolocation.getCurrentPosition(
      (position) =>
        resolve({
          ok: true,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: Math.max(0, Math.round(position.coords.accuracy)),
        }),
      (error) =>
        resolve({
          ok: false,
          reason: error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable",
        }),
      LOCATION_OPTIONS,
    );
  });
}

/**
 * Whether the page already holds the permission, so a returning cashier is not asked again.
 * "prompt" when the browser cannot tell (Safari before 16).
 */
export async function locationPermission(): Promise<"granted" | "denied" | "prompt"> {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "prompt";
  }
}
