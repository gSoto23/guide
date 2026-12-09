import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "../../src/properties/phone.js";

describe("normalizePhone (spec 026, research R5)", () => {
  it("reads Costa Rica numbers with or without the country code", () => {
    expect(normalizePhone("+506 8888 7777")).toBe("50688887777");
    expect(normalizePhone("8888-7777")).toBe("50688887777");
    expect(normalizePhone("(506) 8888.7777")).toBe("50688887777");
  });

  it("reads other countries only with + or 00", () => {
    expect(normalizePhone("+52 55 1234 5678")).toBe("525512345678");
    expect(normalizePhone("0052 55 1234 5678")).toBe("525512345678");
    expect(normalizePhone("55 1234 5678")).toBeNull();
  });

  it("rejects letters and wrong lengths", () => {
    expect(normalizePhone("8888-777")).toBeNull();
    expect(normalizePhone("+1 234")).toBeNull();
    expect(normalizePhone("call me")).toBeNull();
    expect(normalizePhone("+1234567890123456")).toBeNull();
  });

  it("formats numbers for display", () => {
    expect(formatPhone("50688887777")).toBe("+506 8888 7777");
    expect(formatPhone("525512345678")).toBe("+525512345678");
  });
});
