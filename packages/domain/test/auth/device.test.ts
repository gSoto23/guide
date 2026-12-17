import { describe, expect, it } from "vitest";
import { deviceLabel, deviceParts, labelParts } from "../../src/auth/device.js";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const WINDOWS_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70";
const ANDROID_FIREFOX = "Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0";
const LINUX_OPERA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0";

describe("deviceParts (spec 036a FR-032)", () => {
  it.each([
    [IPHONE, "Safari", "iOS"],
    [IPHONE_CHROME, "Chrome", "iOS"],
    [MAC_CHROME, "Chrome", "macOS"],
    [WINDOWS_EDGE, "Edge", "Windows"],
    [ANDROID_FIREFOX, "Firefox", "Android"],
    [LINUX_OPERA, "Opera", "Linux"],
  ])("reads %s", (userAgent, browser, os) => {
    expect(deviceParts(userAgent)).toEqual({ browser, os });
  });

  it("returns nulls for a missing or unknown agent", () => {
    expect(deviceParts(null)).toEqual({ browser: null, os: null });
    expect(deviceParts(undefined)).toEqual({ browser: null, os: null });
    expect(deviceParts("curl/8.7.1")).toEqual({ browser: null, os: null });
  });
});

describe("the stored label (spec 038 FR-059)", () => {
  it.each([
    [{ browser: "Chrome", os: "Android" }, "Chrome on Android"],
    [{ browser: null, os: "iOS" }, "Browser on iOS"],
    [{ browser: "Edge", os: null }, "Edge on unknown OS"],
    [{ browser: null, os: null }, "Browser on unknown OS"],
  ])("keeps the names of %o", (parts, label) => {
    expect(deviceLabel(parts)).toBe(label);
    expect(labelParts(label)).toEqual(parts);
  });

  it("finds no name in anything else", () => {
    expect(labelParts(null)).toEqual({ browser: null, os: null });
    expect(labelParts("something else")).toEqual({ browser: null, os: null });
  });
});
