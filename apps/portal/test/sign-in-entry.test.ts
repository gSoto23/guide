import { describe, expect, it } from "vitest";
import { signInEntryCookie } from "@/lib/sign-in-email";

describe("signInEntryCookie (spec 029 FR-003)", () => {
  it("marks a provider sign-in for /api/auth only, for 15 minutes", () => {
    expect(signInEntryCookie("provider", true)).toBe(
      "guidesk.provider=1; Path=/api/auth; Max-Age=900; SameSite=Lax; Secure",
    );
  });

  it("clears the mark on the host sign-in, and drops Secure on plain http", () => {
    expect(signInEntryCookie("host", false)).toBe(
      "guidesk.provider=; Path=/api/auth; Max-Age=0; SameSite=Lax",
    );
  });
});
