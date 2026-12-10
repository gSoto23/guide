import { describe, expect, it } from "vitest";
import {
  clampDeviceTime,
  correctableUntil,
  isCorrectable,
  isRegistrable,
  registrableUntil,
} from "../../src/index.js";

const at = (iso: string) => new Date(iso);

describe("provider windows (spec 029 FR-015, FR-020, FR-029)", () => {
  const validated = at("2026-12-14T15:00:00Z");

  it("registers within 24 hours of the validation, by the phone's clock", () => {
    expect(registrableUntil(validated).toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(isRegistrable(validated, at("2026-12-15T14:59:59Z"))).toBe(true);
    expect(isRegistrable(validated, at("2026-12-15T15:00:00Z"))).toBe(false);
  });

  it("ends a booking validation 24 hours after the booking's time (spec 030 R2)", () => {
    // Recorded at 23:59 after the booking's time: it ends at the booking's time + 24 h.
    const overAt = at("2026-12-13T15:01:00Z");
    expect(registrableUntil(validated, overAt).toISOString()).toBe("2026-12-14T15:01:00.000Z");
    expect(isRegistrable(validated, at("2026-12-14T15:00:59Z"), overAt)).toBe(true);
    expect(isRegistrable(validated, at("2026-12-14T15:01:00Z"), overAt)).toBe(false);
    // Recorded right at the booking's time: the validation's own 24 hours end first or together.
    expect(registrableUntil(validated, at("2026-12-14T16:00:00Z")).toISOString()).toBe(
      "2026-12-15T15:00:00.000Z",
    );
    expect(registrableUntil(validated, null).toISOString()).toBe("2026-12-15T15:00:00.000Z");
  });

  it("corrects for 30 minutes after arrival", () => {
    const received = at("2026-12-14T15:10:00Z");
    expect(correctableUntil(received).toISOString()).toBe("2026-12-14T15:40:00.000Z");
    expect(isCorrectable(received, at("2026-12-14T15:39:59Z"))).toBe(true);
    expect(isCorrectable(received, at("2026-12-14T15:40:00Z"))).toBe(false);
  });

  it("keeps a device time up to 5 minutes ahead of the arrival", () => {
    const received = at("2026-12-14T15:10:00Z");
    expect(clampDeviceTime(at("2026-12-14T15:14:00Z"), received, validated)).toEqual({
      deviceTime: at("2026-12-14T15:14:00Z"),
      odd: false,
    });
    expect(clampDeviceTime(at("2026-12-14T15:30:00Z"), received, validated)).toEqual({
      deviceTime: at("2026-12-14T15:15:00Z"),
      odd: true,
    });
  });

  it("flags a device time before the validation without changing it", () => {
    const received = at("2026-12-14T15:10:00Z");
    expect(clampDeviceTime(at("2026-12-14T14:58:00Z"), received, validated)).toEqual({
      deviceTime: at("2026-12-14T14:58:00Z"),
      odd: true,
    });
  });
});
