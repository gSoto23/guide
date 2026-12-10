import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";

// next-intl's ESM build doesn't load under Vitest; its routing never sets this cookie anyway.
vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

const { default: proxy } = await import("../proxy");

/**
 * Spec 029 tasks F5: the provider mark is set and cleared only by the sign-in form's submit
 * (`POST /api/v1/sign-in-entry`). Next.js strips its prefetch headers before the proxy runs, so a
 * page-view mark moved on link prefetches; the proxy must never touch it.
 */
describe("the proxy and the provider sign-in mark", () => {
  it("never sets or clears it, on a page view or a prefetch", async () => {
    const prefetches: Record<string, string>[] = [
      {},
      { "next-router-prefetch": "1", rsc: "1" },
      { purpose: "prefetch" },
    ];
    for (const path of ["/es/provider/sign-in", "/es/sign-in", "/en/provider/sign-in", "/en"]) {
      for (const headers of prefetches) {
        const response = await proxy(new NextRequest(`https://portal.example${path}`, { headers }));
        expect(response.headers.get("set-cookie") ?? "", path).not.toContain("guidesk.provider");
      }
    }
  });
});
