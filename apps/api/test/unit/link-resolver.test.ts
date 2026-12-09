import { afterEach, describe, expect, it, vi } from "vitest";
import { FetchLinkResolver, shortLinkRequestUrl } from "../../src/maps/link-resolver.js";

/** The real resolver (research R9): fixed hosts, one manual redirect, a 3-second timeout. */
describe("FetchLinkResolver", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("makes one manual request and reads only the Location header", async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://www.google.com/maps/@9.9,-84.1,14z" },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const target = await new FetchLinkResolver().resolve("https://maps.app.goo.gl/AbC");
    expect(target).toBe("https://www.google.com/maps/@9.9,-84.1,14z");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://maps.app.goo.gl/AbC");
    expect(init.redirect).toBe("manual");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("requests a fixed origin with only the link's path and query", () => {
    expect(shortLinkRequestUrl("https://maps.app.goo.gl/AbC?g_st=ic")).toBe(
      "https://maps.app.goo.gl/AbC?g_st=ic",
    );
    expect(shortLinkRequestUrl(" https://goo.gl/maps/XyZ ")).toBe("https://goo.gl/maps/XyZ");
    expect(shortLinkRequestUrl("https://maps.app.goo.gl//example.com/x")).toBe(
      "https://maps.app.goo.gl//example.com/x",
    );
    expect(shortLinkRequestUrl("https://user@maps.app.goo.gl/AbC")).toBeNull();
    expect(shortLinkRequestUrl("https://maps.app.goo.gl:8443/AbC")).toBeNull();
    expect(shortLinkRequestUrl("http://maps.app.goo.gl/AbC")).toBeNull();
    expect(shortLinkRequestUrl("https://maps.app.goo.gl.example.com/AbC")).toBeNull();
  });

  it("returns null for another host, a non-redirect, or a failed request", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const resolver = new FetchLinkResolver();
    expect(await resolver.resolve("https://example.com/x")).toBeNull();
    expect(await resolver.resolve("https://goo.gl/other")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(await resolver.resolve("https://maps.app.goo.gl/AbC")).toBeNull();
    fetch.mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    expect(await resolver.resolve("https://maps.app.goo.gl/AbC")).toBeNull();
  });
});
