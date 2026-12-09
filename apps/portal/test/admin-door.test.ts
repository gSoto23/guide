import { describe, expect, it, vi } from "vitest";
import { adminPathLocale, hideAdminPage } from "../lib/admin-door";

/**
 * Spec 027 follow-up F4 (research R2): the server hides the admin pages only on a clear "signed
 * out" or "not found" answer from the API; every other answer leaves them to the browser gate.
 */
function answer(status: number, body: unknown, type = "application/problem+json") {
  return vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { "content-type": type } }),
  );
}

describe("adminPathLocale", () => {
  it("matches the admin pages under each locale and nothing else", () => {
    expect(adminPathLocale("/es/admin")).toBe("es");
    expect(adminPathLocale("/en/admin/businesses/new")).toBe("en");
    expect(adminPathLocale("/es/administrar")).toBeNull();
    expect(adminPathLocale("/admin")).toBeNull();
    expect(adminPathLocale("/es/properties")).toBeNull();
  });
});

describe("hideAdminPage", () => {
  const origin = "https://portal.example.test";

  it("hides the page from the signed out and from non-staff", async () => {
    expect(await hideAdminPage(null, origin, answer(401, { code: "unauthenticated" }))).toBe(true);
    expect(await hideAdminPage("s=1", origin, answer(404, { code: "not_found" }))).toBe(true);
  });

  it("asks the API on the public origin with the caller's cookie", async () => {
    const fetcher = answer(404, { code: "not_found" });
    await hideAdminPage("session=abc", origin, fetcher);
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("https://portal.example.test/api/v1/admin/me");
    expect(init.headers).toMatchObject({ cookie: "session=abc" });
  });

  it("leaves staff, passkey prompts, errors and odd answers to the browser gate", async () => {
    const cases = [
      answer(200, { name: "Staff" }, "application/json"),
      answer(403, { code: "step_up_required" }),
      answer(403, { code: "passkey_required" }),
      answer(404, "<html>", "text/html"),
      answer(404, { code: "other" }),
      answer(500, { code: "internal_error" }),
      vi.fn(async () => {
        throw new Error("network");
      }),
    ];
    for (const fetcher of cases) {
      expect(await hideAdminPage("s=1", origin, fetcher as unknown as typeof fetch)).toBe(false);
    }
    expect(await hideAdminPage("s=1", undefined, answer(404, { code: "not_found" }))).toBe(false);
  });
});
