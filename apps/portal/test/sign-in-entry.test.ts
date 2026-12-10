import { describe, expect, it } from "vitest";
import { isProviderReturnPath } from "@/lib/sign-in-email";
import { signInEntryCookie } from "@/lib/sign-in-entry";

describe("signInEntryCookie (spec 029 FR-003)", () => {
  it("marks the provider sign-in page for /api/auth only, HttpOnly, for 15 minutes", () => {
    expect(signInEntryCookie("/es/provider/sign-in", true)).toBe(
      "guidesk.provider=1; Path=/api/auth; Max-Age=900; HttpOnly; SameSite=Lax; Secure",
    );
  });

  it("clears the mark on the host sign-in page, and drops Secure on plain http", () => {
    expect(signInEntryCookie("/en/sign-in", false)).toBe(
      "guidesk.provider=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax",
    );
  });

  it("leaves every other page alone", () => {
    for (const path of ["/es/provider", "/es/verify", "/es/start", "/es/provider/sign-in/x"]) {
      expect(signInEntryCookie(path, true)).toBeNull();
    }
  });
});

describe("isProviderReturnPath", () => {
  it("tells panel pages from invitation links, so the host sign-in drops only the first", () => {
    expect(isProviderReturnPath("/es/provider")).toBe(true);
    expect(isProviderReturnPath("/en/provider/validate/ABCD2345")).toBe(true);
    expect(isProviderReturnPath(`/es/invite/${"a".repeat(43)}`)).toBe(false);
    expect(isProviderReturnPath("/es/providers")).toBe(false);
  });
});
