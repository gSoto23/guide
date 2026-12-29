import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Spec 042 FR-006: the server's first read of four host pages, and what it may send. */
// One test is one request: React's cache() keeps a value for a whole server render (the deadline,
// `/me`), but keeps nothing outside one, so the tests hold it the same way.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <T extends () => unknown>(make: T): T => {
    let kept: { value: unknown } | null = null;
    return (() => (kept ??= { value: make() }).value) as T;
  },
}));

const request = vi.hoisted(() => ({ cookie: null as string | null }));
vi.mock("next/headers", () => ({
  // The request names another host: the read never goes there.
  headers: async () =>
    new Headers({
      host: "elsewhere.example",
      "x-forwarded-host": "elsewhere.example",
      "x-forwarded-proto": "https",
      ...(request.cookie ? { cookie: request.cookie } : {}),
    }),
}));

const WORKSPACE = "11111111-1111-4111-8111-111111111111";
const HOUSE = "22222222-2222-4222-8222-222222222222";
// The portal is on HTTPS in these tests, so the API names the cookie with `__Secure-`.
const SESSION = "__Secure-guidesk.session_token=abc.def%2Bghi%3D";

function me(role: "owner" | "agent" = "owner") {
  return {
    user: { id: "u1", email: "host@example.com", name: "Host", preferredLanguage: "es" },
    memberships: [{ workspaceId: WORKSPACE, workspaceName: "Casa", role, status: "active" }],
    lastWorkspaceId: WORKSPACE,
    mfa: { enabled: false },
    requiresMfaIn: [],
    isStaff: false,
    hasProviderAccess: false,
    support: null,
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
  request.cookie = `NEXT_LOCALE=en; guidesk.session_token=plain; ${SESSION}; guidesk.device=d1; other=y`;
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
    expect(read).toEqual({ userId: "u1", workspaceId: WORKSPACE, data: { date: "2026-12-22" } });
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

  it("reads only the cookie name the API uses here, with a token's characters and length", async () => {
    const { sessionCookie } = await load();
    expect(sessionCookie(null)).toBeNull();
    expect(sessionCookie("guidesk.device=d1; other=y")).toBeNull();
    // Over HTTPS only the secure name counts, and it is never taken from the other name.
    const both = "guidesk.session_token=a; __Secure-guidesk.session_token=b; x.session_token=c";
    expect(sessionCookie(both)).toBe("__Secure-guidesk.session_token=b");
    expect(sessionCookie("guidesk.session_token=a")).toBeNull();
    for (const value of ["", "a b", 'a"b', "a,b", "a\\b", "a\u0000b", "x".repeat(513)]) {
      expect(sessionCookie(`__Secure-guidesk.session_token=${value}`), value).toBeNull();
    }
    expect(sessionCookie(`__Secure-guidesk.session_token=${"x".repeat(512)}`)).not.toBeNull();
    // On plain HTTP (this machine and CI) only the plain name counts.
    vi.stubEnv("PORTAL_URL", "http://localhost:3000");
    expect(sessionCookie(both)).toBe("guidesk.session_token=a");
    expect(sessionCookie("__Secure-guidesk.session_token=b")).toBeNull();
    // With no portal address, there is no name to read.
    vi.stubEnv("PORTAL_URL", "");
    expect(sessionCookie(both)).toBeNull();
    vi.stubEnv("PORTAL_URL", "https://portal.example.com");
    request.cookie = "guidesk.device=d1; guidesk.session_token=plain";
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

  it("gives the page's read only what's left of the same deadline", async () => {
    answer((url) => {
      if (url.endsWith("/me")) {
        return new Promise<Response>((resolve) => setTimeout(() => resolve(json(me())), 600));
      }
      return new Promise<Response>((_, reject) => {
        const signal = calls.find((call) => call.url === url)?.init.signal;
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    });
    const { serverHome } = await load();
    const started = Date.now();
    expect(await serverHome("es")).toBeNull();
    expect(calls).toHaveLength(2);
    expect(calls[0]!.init.signal).toBe(calls[1]!.init.signal);
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("reads only the fixed paths, with ids that are UUIDs", async () => {
    answer((url) => (url.endsWith("/me") ? json(me()) : json({ ok: true })));
    const { serverGuide } = await load();
    expect(await serverGuide("../../me")).toBeNull();
    expect(await serverGuide(`${HOUSE}?x=1`)).toBeNull();
    expect(calls).toEqual([]);
    expect(await serverGuide(HOUSE)).toEqual({
      userId: "u1",
      workspaceId: WORKSPACE,
      data: { ok: true },
    });
    expect(calls.at(-1)!.url).toBe(
      `http://127.0.0.1:4000/api/v1/workspaces/${WORKSPACE}/properties/${HOUSE}/guide`,
    );
  });

  it("hands the browser the data only for the same person in the same workspace", async () => {
    const { dataFor } = await import("../lib/use-server-read");
    const read = { userId: "u1", workspaceId: WORKSPACE, data: { ok: true } };
    expect(dataFor(read, "u1", WORKSPACE)).toEqual({ ok: true });
    // Another account in the same workspace (an «Invitado» after the owner, say) reads its own.
    expect(dataFor(read, "u2", WORKSPACE)).toBeNull();
    expect(dataFor(read, "u1", HOUSE)).toBeNull();
    expect(dataFor(read, undefined, WORKSPACE)).toBeNull();
    expect(dataFor(read, "u1", undefined)).toBeNull();
    expect(dataFor(null, "u1", WORKSPACE)).toBeNull();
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

  it("is never started by a prefetch: nothing asks for a full one", () => {
    // Without a loading boundary or partial prerendering, a default prefetch renders no server
    // component, so only a full prefetch would read, and the guide editor's read can start an AI
    // draft (auditor's review of spec 042).
    const root = resolve(__dirname, "..");
    const sources = (folder: string): string[] =>
      readdirSync(folder).flatMap((name) => {
        const path = join(folder, name);
        if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sources(path);
        return /\.tsx?$/.test(name) ? [path] : [];
      });
    const found = [...sources(join(root, "app")), ...sources(join(root, "components"))].filter(
      (file) =>
        /[\\/]loading\.tsx$/.test(file) ||
        /prefetch=\{true\}|\.prefetch\(/.test(readFileSync(file, "utf8")),
    );
    expect(found).toEqual([]);
    expect(readFileSync(join(root, "next.config.ts"), "utf8")).not.toMatch(/cacheComponents|ppr/);
  });
});
