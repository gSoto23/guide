import { describe, expect, it } from "vitest";
import { formatColones, formatMoney, formatUsd } from "../lib/provider/format";

/** Spec 035 FR-025: one colones and one dollars format on every page. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("money", () => {
  it("writes colones whole, with the colón sign", () => {
    expect(plain(formatColones("es", 4_475))).toBe("₡4 475");
    expect(formatColones("en", 4_475)).toBe("₡4,475");
  });

  it("writes dollars as «USD», with cents only when there are some", () => {
    expect(formatUsd("es", 8_500)).toBe("USD\u00a085");
    expect(formatUsd("es", 823)).toBe("USD\u00a08,23");
    expect(formatUsd("en", 823)).toBe("USD\u00a08.23");
    expect(formatUsd("es", 0)).toBe("USD\u00a00");
  });

  it("formats an extra's price by its currency, never as «US$»", () => {
    expect(formatMoney("es", 30, "USD")).toBe("USD\u00a030");
    expect(formatMoney("es", 12.5, "USD")).toBe("USD\u00a012,50");
    expect(plain(formatMoney("es", 15_000, "CRC"))).toBe("₡15 000");
    expect(formatMoney("es", 85, "USD")).not.toContain("US$");
  });
});
