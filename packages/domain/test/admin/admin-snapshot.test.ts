import { describe, expect, it } from "vitest";
import { ADMIN_SNAPSHOT_MAX_BYTES, adminSnapshot } from "../../src/index.js";

describe("admin snapshots (research R4, SEC-27)", () => {
  it("keeps plain values and turns dates into ISO strings", () => {
    const at = new Date("2026-12-09T12:00:00Z");
    const result = adminSnapshot({ name: "Soda", at }, { name: "Soda La Fortuna", at });
    expect(result.before).toEqual({ name: "Soda", at: "2026-12-09T12:00:00.000Z" });
    expect(result.after).toEqual({ name: "Soda La Fortuna", at: "2026-12-09T12:00:00.000Z" });
  });

  it("keeps postal and distrito codes readable", () => {
    const result = adminSnapshot(null, { districtCode: "21004", postalCode: "21004" });
    expect(result.after).toEqual({ districtCode: "21004", postalCode: "21004" });
  });

  it("records restricted keys only as changed or unchanged", () => {
    const result = adminSnapshot(
      { gateCode: "1234", wifi: { secret: "a" }, note: "x" },
      { gateCode: "9999", wifi: { secret: "a" }, note: "y" },
    );
    expect(result.before).toEqual({
      gateCode: "[changed]",
      wifi: { secret: "[unchanged]" },
      note: "x",
    });
    expect(result.after).toEqual({
      gateCode: "[changed]",
      wifi: { secret: "[unchanged]" },
      note: "y",
    });
  });

  it("cuts long text and caps each side", () => {
    const long = "a".repeat(5000);
    expect(adminSnapshot(null, { text: long }).after?.text).toMatch(/…\[cut\]$/);
    const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, long]));
    const after = adminSnapshot(null, many).after ?? {};
    expect(new TextEncoder().encode(JSON.stringify(after)).length).toBeLessThanOrEqual(
      ADMIN_SNAPSHOT_MAX_BYTES,
    );
    expect(after.k0).toBe("[too large]");
  });

  it("returns null sides for creates and deletes", () => {
    expect(adminSnapshot(null, { a: 1 }).before).toBeNull();
    expect(adminSnapshot({ a: 1 }, null).after).toBeNull();
  });
});
