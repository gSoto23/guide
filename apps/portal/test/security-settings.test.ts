import { describe, expect, it } from "vitest";
import { deviceName, orderSessions } from "../lib/security-sessions";

const words = {
  device: (browser: string, os: string) => `${browser} en ${os}`,
  browser: "Navegador",
  unknown: "Dispositivo desconocido",
};
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("Seguridad sessions (spec 036a FR-032)", () => {
  it("names the browser and system in the page's language", () => {
    expect(deviceName({ token: "a", userAgent: MAC_CHROME }, words)).toBe("Chrome en macOS");
    expect(deviceName({ token: "a", userAgent: "Mozilla/5.0 (Linux; Android 15)" }, words)).toBe(
      "Navegador en Android",
    );
    expect(deviceName({ token: "a", userAgent: "curl/8.7.1" }, words)).toBe(
      "Dispositivo desconocido",
    );
  });

  it("keeps the stored label when there is no User-Agent", () => {
    expect(deviceName({ token: "a", deviceLabel: "Safari on iOS" }, words)).toBe("Safari on iOS");
    expect(deviceName({ token: "a" }, words)).toBe("Dispositivo desconocido");
  });

  it("puts this device first, then the most recently active", () => {
    const sessions = [
      { token: "old", updatedAt: "2026-12-01T10:00:00Z" },
      { token: "mine", updatedAt: "2026-12-02T10:00:00Z" },
      { token: "new", updatedAt: "2026-12-14T10:00:00Z" },
    ];
    expect(orderSessions(sessions, "mine").map((s) => s.token)).toEqual(["mine", "new", "old"]);
    expect(orderSessions(sessions, null).map((s) => s.token)).toEqual(["new", "mine", "old"]);
  });
});
