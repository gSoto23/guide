import { describe, expect, it } from "vitest";
import { wholeTimes } from "../src/time-text.js";

describe("wholeTimes", () => {
  it.each([
    ["Vence hoy, 6:54 p. m.", "Vence hoy, 6:54 p. m."],
    ["18 dic 2026, 6:54 a. m.", "18 dic 2026, 6:54 a. m."],
    ["Dec 18, 2026, 6:54 PM", "Dec 18, 2026, 6:54 PM"],
    ["12/18/2026, 6:54:07 AM UTC", "12/18/2026, 6:54:07 AM UTC"],
    ["De 7:00 a. m. a 5:30 p. m.", "De 7:00 a. m. a 5:30 p. m."],
  ])("keeps the time in %j whole", (text, whole) => {
    expect(wholeTimes(text)).toBe(whole);
  });

  it.each(["18 dic 2026, 18:54", "Casa 3 a mano", "a 510 m · 2 amigos", "2 PMs"])(
    "leaves %j as it is",
    (text) => {
      expect(wholeTimes(text)).toBe(text);
    },
  );
});
