import { afterEach, describe, expect, it, vi } from "vitest";
import { fixtureGuide } from "../src/fixtures/guide.js";
import { FIXTURE_HOUSE_ID, FIXTURE_PUBLIC_ID, fixtureHandler, get } from "./helpers.js";

/**
 * Spec 040 Part H (design D2): the house link opens the whole guide only for a stay session of the
 * house; alone it shows the house and Emergencias. The fixture guide is a stay session's, the
 * house fixture what the API answers without one.
 */
const handle = fixtureHandler();
const stay = `/g/${FIXTURE_PUBLIC_ID}`;
const house = `/g/${FIXTURE_HOUSE_ID}`;
const SECTION = "00000000-0000-4000-8000-000000000001";
const EXTRA = "00000000-0000-4000-8000-0000000000e1";
const SODA = "00000000-0000-4000-8000-0000000000b1";
const CODE = "HM2A4B6C8D";

const hiddenOf = (html: string, id: string) =>
  new RegExp(`<[^>]*id="${id}"[^>]*\\shidden=""`).test(html);

describe("no guide response is cached on the way (FR-H06, audit condition 1)", () => {
  // Every guide page and redirect, with a stay session and with the house link alone.
  const routes: [string, number][] = [
    [`${stay}`, 302],
    [`${stay}?r=${CODE}`, 200],
    [`${stay}/es?r=${CODE}`, 200],
    [`${stay}/es`, 200],
    [`${stay}/es/emergency`, 200],
    [`${stay}/es/arrival`, 200],
    [`${stay}/es/${SECTION}`, 200],
    [`${stay}/es/extras`, 200],
    [`${stay}/es/extras/${EXTRA}`, 200],
    [`${stay}/es/extras/00000000-0000-4000-8000-0000000000ff`, 302],
    [`${stay}/es/benefits`, 200],
    [`${stay}/es/benefits?part=list`, 200],
    [`${stay}/es/benefits/code`, 200],
    [`${stay}/es/benefits/points`, 200],
    [`${stay}/es/benefits/redeem`, 200],
    [`${stay}/es/benefits/${SODA}`, 200],
    [`${stay}/es/benefits/${SODA}/code`, 200],
    [`${stay}/es/benefits/${SODA}/book`, 200],
    [`${stay}/es/explore`, 302],
    [`${house}`, 302],
    [`${house}?r=${CODE}`, 200],
    [`${house}/en?r=${CODE}`, 200],
    [`${house}/es`, 200],
    [`${house}/es/emergency`, 200],
    [`${house}/es/arrival`, 302],
    [`${house}/es/${SECTION}`, 302],
    [`${house}/es/extras`, 302],
    [`${house}/es/extras/${EXTRA}`, 302],
    [`${house}/es/benefits`, 302],
    [`${house}/es/benefits/${SODA}`, 302],
    [`${house}/es/benefits/${SODA}/code`, 302],
  ];

  it.each(routes)("%s answers %i with private, no-store", async (path, status) => {
    const response = await handle(get(path));
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("the house link alone (FR-H05)", () => {
  it("shows the house, the note and Emergencias, and nothing else of the guide", async () => {
    const response = await handle(get(`${house}/es`));
    expect(response.headers.get("x-guidesk-offline")).toBe("forget");
    const html = await response.text();
    expect(html).toContain("Abre el enlace que te envió tu anfitrión");
    expect(html).toContain(`href="${house}/es/emergency"`);
    expect(hiddenOf(html, "reservation")).toBe(true);
    expect(html).not.toMatch(/data-house-notice=""[^>]*hidden/);
    // No Wi-Fi, check-in, blocks, extras, Benefits or chat.
    const full = await (await handle(get(`${stay}/es`))).text();
    expect(full).toContain("Wi-Fi");
    expect(html).not.toContain("Wi-Fi");
    expect(html).not.toContain("data-ask");
    expect(html).not.toContain(`${house}/es/extras`);
    expect(html).not.toContain(`${house}/es/benefits`);
  });

  it("sends every other page home, and keeps Emergencias", async () => {
    for (const path of ["arrival", SECTION, "extras", "benefits", `benefits/${SODA}`]) {
      const response = await handle(get(`${house}/es/${path}`));
      expect(response.headers.get("location"), path).toBe(`${house}/es`);
    }
    const emergency = await handle(get(`${house}/en/emergency`));
    expect(emergency.status).toBe(200);
    expect(emergency.headers.get("x-guidesk-offline")).toBe("forget");
  });
});

describe("the reservation's code in the address (FR-H01, audit condition 5)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens the look before the bare link's redirect, and never writes the code back", async () => {
    const response = await handle(get(`${house}?r=${CODE}`, { "accept-language": "en" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-guidesk-offline")).toBe("forget");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const html = await response.text();
    expect(html).toContain('lang="en"');
    expect(html).not.toContain(CODE);
    expect(hiddenOf(html, "reservation")).toBe(false);
    expect(html).toMatch(/data-house-notice=""[^>]*hidden/);
    expect(html).toContain("<noscript>");
    // No third-party request: no map frame on the page.
    expect(html).not.toContain("<iframe");
  });

  it("looks the code up from the house's view when the device holds a stay session", async () => {
    // The code wins over the session the device has (FR-H02): the page asks the API for the house
    // without the cookie, and keeps the way back to that session's guide for a code that isn't one.
    const token = "A".repeat(42) + "b";
    const held = fixtureGuide(FIXTURE_PUBLIC_ID, "en")!;
    const houseView = { ...fixtureGuide(FIXTURE_HOUSE_ID, "en")!, publicId: FIXTURE_PUBLIC_ID };
    const cookies: (string | undefined)[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const cookie = (init.headers as Record<string, string>).cookie;
      cookies.push(cookie);
      return Response.json(cookie ? held : houseView);
    });
    const response = await fixtureHandler({ fixtures: false, secure: false })(
      get(`${stay}/en?r=${CODE}`, { cookie: `guidesk_guest=${token}` }),
    );
    expect(response.status).toBe(200);
    expect(cookies).toEqual([`guidesk_guest=${token}`, undefined]);
    const html = await response.text();
    expect(html).not.toContain(CODE);
    expect(hiddenOf(html, "reservation")).toBe(false);
    expect(html).toContain(`data-stay-guide="${stay}/en"`);
    // The house's view, not the held stay's guide.
    expect(html).toContain("data-house-notice");
    expect(html).not.toContain(`${stay}/en/extras`);
  });

  it("keeps `r` as the Benefits distance on sub-pages", async () => {
    const response = await handle(get(`${stay}/es/benefits?r=25`));
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain('id="reservation"');
  });
});

describe("what the guide server sends to the API (FR-H07, audit condition 2)", () => {
  const token = "A".repeat(42) + "b";
  const guide = fixtureGuide(FIXTURE_PUBLIC_ID, "es")!;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sentCookie = async (secure: boolean, cookie: string) => {
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return Response.json(guide);
    });
    await fixtureHandler({ fixtures: false, secure })(get(`${stay}/es`, { cookie }));
    expect(calls).toHaveLength(1);
    expect(calls[0]![0].startsWith("http://api.invalid/api/v1/guest/guides/")).toBe(true);
    return (calls[0]![1].headers as Record<string, string>).cookie;
  };

  it("forwards the guest session cookie alone", async () => {
    expect(await sentCookie(false, `guidesk_lang=en; guidesk_guest=${token}; other=1`)).toBe(
      `guidesk_guest=${token}`,
    );
    expect(await sentCookie(true, `__Host-guidesk_guest=${token}; guidesk_guest=x`)).toBe(
      `__Host-guidesk_guest=${token}`,
    );
  });

  it("forwards no cookie without a well-formed session token", async () => {
    expect(await sentCookie(false, "guidesk_lang=en; other=1")).toBeUndefined();
    expect(await sentCookie(false, `guidesk_guest=${token}x`)).toBeUndefined();
    expect(await sentCookie(false, "guidesk_guest=a;b")).toBeUndefined();
    expect(await sentCookie(true, `guidesk_guest=${token}`)).toBeUndefined();
  });
});
