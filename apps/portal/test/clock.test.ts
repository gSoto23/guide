import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatClockAt, formatClockText, formatDayAndClock } from "../lib/clock";

const COSTA_RICA = "America/Costa_Rica";

describe("the portal's clock (spec 039 FR-105)", () => {
  it("writes Spanish times in 24 hours, «07:00» to «23:59»", () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const clock = `${String(hour).padStart(2, "0")}:05`;
      expect(formatClockText("es", clock)).toBe(clock);
    }
    // 05:30 UTC on 1 December is 23:30 on 30 November in Costa Rica.
    expect(formatClockAt("es", "2026-12-01T05:30:00Z", COSTA_RICA)).toBe("23:30");
    expect(
      formatDayAndClock(
        "es-CR",
        "es",
        "2026-12-01T13:41:00Z",
        { day: "numeric", month: "short" },
        COSTA_RICA,
      ),
    ).toBe("1 dic, 07:41");
  });

  it("keeps English on the 12-hour clock, with the time on one line", () => {
    expect(formatClockText("en", "19:00")).toBe("7:00\u00a0PM");
    expect(formatClockAt("en", "2026-12-01T05:30:00Z", COSTA_RICA)).toBe("11:30\u00a0PM");
  });

  it("is the only place in the portal that says how to write an hour", () => {
    const root = path.join(__dirname, "..");
    const own = path.join(root, "lib", "clock.ts");
    const sources = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return sources(file);
        // Finder copies («clock 2.ts») are never committed; CI refuses them before any test.
        return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(" ") ? [file] : [];
      });
    const files = ["app", "components", "lib"].flatMap((dir) => sources(path.join(root, dir)));
    expect(files.length).toBeGreaterThan(100);
    const setsAnHour =
      /\bhour\s*:|\btimeStyle\b|\bhour12\b|\bhourCycle\b|toLocaleTimeString|toLocaleString\(/;
    const offenders = files.filter(
      (file) => file !== own && setsAnHour.test(readFileSync(file, "utf8")),
    );
    expect(offenders.map((file) => path.relative(root, file))).toEqual([]);
  });
});
