import { describe, expect, it } from "vitest";
import { isProviderReturnPath } from "@/lib/sign-in-email";

describe("isProviderReturnPath (spec 029 FR-003)", () => {
  it("tells panel pages from invitation links, so the host sign-in drops only the first", () => {
    expect(isProviderReturnPath("/es/provider")).toBe(true);
    expect(isProviderReturnPath("/en/provider/validate/ABCD2345")).toBe(true);
    expect(isProviderReturnPath(`/es/invite/${"a".repeat(43)}`)).toBe(false);
    expect(isProviderReturnPath("/es/providers")).toBe(false);
  });
});
