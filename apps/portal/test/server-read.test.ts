import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Spec 042 FR-006: the server's first read of four host pages, and what it may send. */
const request = vi.hoisted(() => ({ cookie: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(request.cookie ? { cookie: request.cookie } : {}),
}));

const WORKSPACE = "11111111-1111-4111-8111-111111111111";
const HOUSE = "22222222-2222-4222-8222-222222222222";
const SESSION = "guidesk.session_token=abc.def%2Bghi%3D";

function me(role: "owner" | "agent" = "owner") {
  return {
    user: { id: "u1", email: "host@example.com", name: "Host", preferredLanguage: "es" },
    memberships: [{ workspaceId: WORKSPACE, workspaceName: "Casa", role, status: "active" }],
    lastWorkspaceId: WORKSPACE,
    mfa: { enabled: false },
    requiresMfaIn: [],
    isStaff: false,
    hasProviderAccess: false,
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let calls: { url: string; init: RequestInit }[] = [];
function answer(route: (url: string) => Response | Promise<Response>) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL, init: RequestInit) => {
      calls.push({ url: url.toString(), init });
      return route(url.toString());
    }),
  );
}

async function load() {
  vi.resetModules();
  return import("../lib/server-read");
}

beforeEach(() => {
  request.cookie = `theme=x; ${SESSION}; guidesk.device=d1; other=y`;
  vi.stubEnv("API_PROXY_URL", "http://127.0.0.1:4000/ignored/path");
  vi.stubEnv("PORTAL_URL", "https://portal.example.com");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the server read (spec 042 FR-006)", () => {
  it("sends only the session cookie, by GET, to the configured address, never following redirects", async () => {
    answer((url) => (url.endsWith("/me") ? json(me()) : json({ date: "2026-12-22" })));
    const { serverHome } = await load();
    const read = await serverHome("es");
    expect(read).toEqual({ workspaceId: WORKSPACE, data: { date: "2026-12-22" } });
    expect(calls.map((call) => call.url)).toEqual([
      "http://127.0.0.1:4000/api/v1/me",
      `http://127.0.0.1:4000/api/v1/workspaces/${WORKSPACE}/home?lang=es`,
    ]);
    for (const { init } of calls) {
      expect(init.method).toBe("GET");
      expect(init.redirect).toBe("manual");
      expect(init.cache).toBe("no-store");
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(init.headers).toEqual({ cookie: SESSION, accept: "application/json" });
    }
  });

  it("uses the portal's own address when there is no rewrite target", async () => {
    vi.stubEnv("API_PROXY_URL", "");
    answer(() => json(me()));
    const { serverMe } = await load();
    await serverMe();
    expect(calls[0]!.url).toBe("https://portal.example.com/api/v1/me");
  });

  it("reads nothing without a session, and the secure cookie wins", async () => {
    const { sessionCookie } = await load();
    expect(sessionCookie(null)).toBeNull();
    expect(sessionCookie("guidesk.device=d1; other=y")).toBeNull();
    expect(sessionCookie("guidesk.session_token=")).toBeNull();
    expect(
      sessionCookie("guidesk.session_token=a; __Secure-guidesk.session_token=b; x.session_token=c"),
    ).toBe("__Secure-guidesk.session_token=b");
    request.cookie = "guidesk.device=d1";
    answer(() => json(me()));
    const { serverMe } = await load();
    expect(await serverMe()).toBeNull();
    expect(calls).toEqual([]);
  });

  it("gives up on anything but a 200 with JSON: the browser then loads the page", async () => {
    for (const response of [
      () => new Response(null, { status: 302, headers: { location: "https://elsewhere.example" } }),
      () => json({ code: "unauthenticated" }, 401),
      () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }),
      () => json({ unexpected: true }),
      () => Promise.reject(new Error("offline")),
    ]) {
      answer(response);
      const { serverMe, serverHome } = await load();
      expect(await serverMe()).toBeNull();
      expect(await serverHome("es")).toBeNull();
    }
  });

  it("stops waiting at the deadline", async () => {
    answer(
      (url) =>
        new Promise<Response>((_, reject) => {
          const signal = calls.find((call) => call.url === url)?.init.signal;
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
    );
    const { serverMe } = await load();
    const started = Date.now();
    expect(await serverMe()).toBeNull();
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("reads only the fixed paths, with ids that are UUIDs", async () => {
    answer((url) => (url.endsWith("/me") ? json(me()) : json({ ok: true })));
    const { serverGuide } = await load();
    expect(await serverGuide("../../me")).toBeNull();
    expect(await serverGuide(`${HOUSE}?x=1`)).toBeNull();
    expect(calls).toEqual([]);
    expect(await serverGuide(HOUSE)).toEqual({ workspaceId: WORKSPACE, data: { ok: true } });
    expect(calls.at(-1)!.url).toBe(
      `http://127.0.0.1:4000/api/v1/workspaces/${WORKSPACE}/properties/${HOUSE}/guide`,
    );
  });

  it("asks for the start options only for those who may add a house", async () => {
    answer((url) => (url.endsWith("/me") ? json(me("agent")) : json({ ok: true })));
    const { serverStartOptions } = await load();
    expect(await serverStartOptions()).toBeNull();
    expect(calls.map((call) => call.url)).toEqual(["http://127.0.0.1:4000/api/v1/me"]);
  });

  it("draws Propiedades only when one page holds every house", async () => {
    const list = (nextCursor: string | null) => ({ items: [{ id: HOUSE }], nextCursor });
    for (const [cursor, drawn] of [
      [null, true],
      ["next", false],
    ] as const) {
      answer((url) =>
        url.endsWith("/me")
          ? json(me())
          : url.includes("/limits")
            ? json({ used: 1, max: 2 })
            : json(list(cursor)),
      );
      const { serverProperties } = await load();
      const read = await serverProperties();
      expect(read !== null).toBe(drawn);
      expect(calls.some((call) => call.url.endsWith("/properties?limit=100"))).toBe(true);
    }
  });
});
