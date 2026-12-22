import { afterEach, describe, expect, it, vi } from "vitest";
import type { TvView } from "@guidesk/contracts";
import { fixtureHandler, get } from "./helpers.js";

/**
 * Spec 040 Part I (FR-I02, FR-I05 to FR-I08): the guide's TV page and picture over a stubbed API,
 * and the QR's `/t/` page. The API's own rules (pairing, the stay, the limits) are its tests'.
 * Fictional data.
 */
const LINK = "k7m2-x9qd-4hrw-p3tz";
const TV_TOKEN = "A".repeat(42) + "b";
const QR = { size: 25, path: "M2 2h7V3H2zM4 4h3V5H4z" };

const view = (change: Partial<TvView> = {}): TvView => ({
  name: "Casa Colibrí",
  zone: "Cóbano, Puntarenas",
  cover: { url: "https://media.example.com/cover.webp?sig=1", alt: "La casa" },
  screen: "paired",
  qr: QR,
  ...change,
});

let calls: [string, RequestInit][] = [];

function api(answer: () => Response) {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push([url, init]);
    return answer();
  });
  return fixtureHandler({ fixtures: false });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the TV page (FR-I06, FR-I07)", () => {
  it("asks the API with the link in a JSON body and the TV's cookie alone", async () => {
    const handle = api(() => Response.json(view()));
    const response = await handle(
      get("/tv/K7M2X9QD4HRWP3TZ", {
        cookie: `guidesk_guest=${TV_TOKEN}; guidesk_tv=${TV_TOKEN}; other=1`,
        "x-forwarded-for": "203.0.113.9",
      }),
    );
    expect(response.status).toBe(200);
    expect(calls).toHaveLength(1);
    const [url, init] = calls[0]!;
    expect(url).toBe("http://api.invalid/api/v1/guest/tv/view");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ link: LINK });
    const headers = init.headers as Record<string, string>;
    expect(headers.cookie).toBe(`guidesk_tv=${TV_TOKEN}`);
    expect(headers["x-forwarded-for"]).toBe("203.0.113.9");
  });

  it("shows the QR during a stay, in Spanish and English, with no script and no referrer", async () => {
    const response = await api(() => Response.json(view()))(get(`/tv/${LINK}`));
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const csp = response.headers.get("content-security-policy")!;
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain("script-src");
    expect(csp).toContain("img-src 'self' https://media.example.com");
    const html = await response.text();
    expect(html).not.toContain("<script");
    expect(html).toContain('<meta http-equiv="refresh" content="60"/>');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect(html).toContain("Escanea para abrir tu guía");
    expect(html).toContain("Llegada, Wi-Fi, normas y qué hacer cerca");
    expect(html).toContain('<p class="tv-line" lang="en">Scan to open your guide</p>');
    expect(html).toContain(`<path fill="var(--qr)" d="${QR.path}"></path>`);
    expect(html).toContain('src="https://media.example.com/cover.webp?sig=1"');
    expect(html).toContain('src="/assets/logo-white.test.svg" alt="Guidesk"');
    expect(html).toContain('href="/assets/tv.test.css"');
  });

  it("between stays shows the zone, the name and the welcome, without a QR", async () => {
    const html = await (
      await api(() => Response.json(view({ qr: null })))(get(`/tv/${LINK}`))
    ).text();
    expect(html).toContain('<p class="tv-name">Cóbano, Puntarenas</p>');
    expect(html).toContain('<h1 class="tv-title">Casa Colibrí</h1>');
    expect(html).toContain('Te damos la bienvenida<!-- --> · <span lang="en">Welcome</span>');
    expect(html).not.toContain("tv-card");
    expect(html).not.toContain("Escanea");
  });

  it("never draws a QR whose path holds anything but path commands", async () => {
    const bad = view({ qr: { size: 25, path: 'M2 2h7"/><script>alert(1)</script>' } });
    const html = await (await api(() => Response.json(bad))(get(`/tv/${LINK}`))).text();
    expect(html).not.toContain("tv-card");
    expect(html).not.toContain("<script");
  });

  it("offers «Usar este televisor» as a plain form to the API, sending the referrer to itself only", async () => {
    const response = await api(() => Response.json(view({ screen: "pair", qr: null })))(
      get(`/tv/${LINK}`),
    );
    expect(response.headers.get("referrer-policy")).toBe("same-origin");
    expect(response.headers.get("content-security-policy")).toContain("form-action 'self'");
    const html = await response.text();
    expect(html).toContain('<form action="/api/v1/guest/tv/pair" method="post">');
    expect(html).toContain(`<input type="hidden" name="link" value="${LINK}"/>`);
    expect(html).toContain('<button type="submit">Usar este televisor</button>');
    // Waiting for a tap: no reload under the remote's cursor.
    expect(html).not.toContain('http-equiv="refresh"');
    expect(html).not.toContain("tv-card");
  });

  it("points a TV that can't pair to Compartir, and reloads it every minute", async () => {
    for (const [screen, title] of [
      ["closed", "Conecta este televisor desde Compartir"],
      ["full", "Esta casa ya tiene 5 pantallas"],
    ] as const) {
      const response = await api(() => Response.json(view({ screen, qr: null })))(
        get(`/tv/${LINK}`),
      );
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
      const html = await response.text();
      expect(html).toContain(title);
      expect(html).toContain('<meta http-equiv="refresh" content="60"/>');
      expect(html).not.toContain("<form");
    }
  });

  it("answers an unknown or malformed link as unavailable, and the limit as 429", async () => {
    expect((await api(() => new Response(null, { status: 404 }))(get(`/tv/${LINK}`))).status).toBe(
      404,
    );
    expect((await api(() => new Response(null, { status: 429 }))(get(`/tv/${LINK}`))).status).toBe(
      429,
    );
    const malformed = await api(() => Response.json(view()))(get("/tv/not-a-tv-link"));
    expect(malformed.status).toBe(404);
    expect(calls).toHaveLength(0);
  });
});

describe("the TV's picture (FR-I07)", () => {
  it("passes the PNG and a new screen's cookie through, never cached", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const handle = api(
      () =>
        new Response(png, {
          headers: {
            "content-type": "image/png",
            "set-cookie": `guidesk_tv=${TV_TOKEN}; Path=/; HttpOnly; SameSite=Strict`,
          },
        }),
    );
    const response = await handle(get(`/tv/${LINK}.png`));
    expect(response.status).toBe(200);
    expect(calls[0]![0]).toBe("http://api.invalid/api/v1/guest/tv/image");
    expect(JSON.parse(String(calls[0]![1].body))).toEqual({ link: LINK });
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toContain("guidesk_tv=");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
  });

  it("answers 404 and 429 without a body", async () => {
    for (const status of [404, 429]) {
      const response = await api(() => new Response(null, { status }))(get(`/tv/${LINK}.png`));
      expect(response.status).toBe(status);
      expect(await response.text()).toBe("");
    }
  });
});

describe("the QR's /t/ page (FR-I05)", () => {
  it("is the stay link's exchange page, never cached and never sent to the API", async () => {
    const handle = api(() => Response.json({}));
    const response = await handle(get(`/t/${"A".repeat(92)}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(calls).toHaveLength(0);
  });
});
