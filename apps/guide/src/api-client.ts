import type {
  BenefitsScope,
  GuestBenefits,
  GuestBenefitsBusiness,
  GuestExtras,
  GuestGuide,
  TvView,
} from "@guidesk/contracts";
import type { GuideConfig } from "./config.js";
import {
  fixtureBenefits,
  fixtureBenefitsBusiness,
  fixtureExtras,
  fixtureGuide,
} from "./fixtures/guide.js";

/**
 * What the guide server forwards for a guest's request (spec 040 FR-H07): the address, and the
 * guest session cookie alone as `name=value`, never the browser's whole Cookie header.
 */
export interface GuestCaller {
  forwardedFor?: string | undefined;
  session?: string | undefined;
}

function guestHeaders(config: GuideConfig, caller: GuestCaller): Record<string, string> {
  return {
    accept: "application/json",
    ...(caller.forwardedFor ? { "x-forwarded-for": caller.forwardedFor } : {}),
    ...(caller.session ? { cookie: caller.session } : {}),
    ...(config.edgeSecret ? { "x-guidesk-edge": config.edgeSecret } : {}),
  };
}

export type GuideResult =
  | { kind: "ok"; guide: GuestGuide }
  | { kind: "unavailable" }
  | { kind: "rate_limited" }
  | { kind: "error" };

/**
 * Reads the guide from the API's guest route (contracts/http-api.md): the whole guide for this
 * house's stay session, else the house alone (spec 040 FR-H05).
 */
export async function fetchGuide(
  config: GuideConfig,
  publicId: string,
  lang: "es" | "en",
  caller: GuestCaller = {},
): Promise<GuideResult> {
  if (config.fixtures) {
    const guide = fixtureGuide(publicId, lang);
    return guide ? { kind: "ok", guide } : { kind: "unavailable" };
  }
  try {
    const response = await fetch(`${config.apiUrl}/api/v1/guest/guides/${publicId}?lang=${lang}`, {
      headers: guestHeaders(config, caller),
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404) return { kind: "unavailable" };
    if (response.status === 429) return { kind: "rate_limited" };
    if (!response.ok) return { kind: "error" };
    return { kind: "ok", guide: (await response.json()) as GuestGuide };
  } catch {
    return { kind: "error" };
  }
}

type Fetched<T> =
  { kind: "ok"; data: T } | { kind: "unavailable" } | { kind: "rate_limited" } | { kind: "error" };

/** A guest route on the API, for server-side rendering. */
async function getGuest<T>(
  config: GuideConfig,
  path: string,
  caller: GuestCaller,
): Promise<Fetched<T>> {
  try {
    const response = await fetch(`${config.apiUrl}/api/v1/guest/${path}`, {
      headers: guestHeaders(config, caller),
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404) return { kind: "unavailable" };
    if (response.status === 429) return { kind: "rate_limited" };
    if (!response.ok) return { kind: "error" };
    return { kind: "ok", data: (await response.json()) as T };
  } catch {
    return { kind: "error" };
  }
}

export type ExtrasResult =
  | { kind: "ok"; extras: GuestExtras }
  | { kind: "unavailable" }
  | { kind: "rate_limited" }
  | { kind: "error" };

/** Feature 008: the property's visible extras (contracts/http-api.md). */
export async function fetchExtras(
  config: GuideConfig,
  publicId: string,
  lang: "es" | "en",
  caller: GuestCaller = {},
): Promise<ExtrasResult> {
  if (config.fixtures) {
    const extras = fixtureExtras(publicId, lang);
    return extras ? { kind: "ok", extras } : { kind: "unavailable" };
  }
  const result = await getGuest<GuestExtras>(
    config,
    `guides/${publicId}/extras?lang=${lang}`,
    caller,
  );
  return result.kind === "ok" ? { kind: "ok", extras: result.data } : result;
}

/** Spec 028: the zone's businesses and the session stay's code (contracts/api.md). */
export async function fetchBenefits(
  config: GuideConfig,
  publicId: string,
  lang: "es" | "en",
  view: { scope: BenefitsScope; category: "food" | "tours" | "souvenirs" | null; page: number },
  caller: GuestCaller = {},
): Promise<Fetched<GuestBenefits>> {
  if (config.fixtures) {
    const data = fixtureBenefits(publicId, lang, view);
    return data ? { kind: "ok", data } : { kind: "unavailable" };
  }
  const query = new URLSearchParams({ lang, scope: String(view.scope) });
  if (view.category) query.set("category", view.category);
  if (view.page > 1) query.set("page", String(view.page));
  return getGuest<GuestBenefits>(config, `guides/${publicId}/benefits?${query}`, caller);
}

/** Spec 028: one business of the zone, with its photos, hours and souvenirs. */
export async function fetchBenefitsBusiness(
  config: GuideConfig,
  publicId: string,
  businessId: string,
  lang: "es" | "en",
  caller: GuestCaller = {},
): Promise<Fetched<GuestBenefitsBusiness>> {
  if (config.fixtures) {
    const data = fixtureBenefitsBusiness(publicId, businessId, lang);
    return data ? { kind: "ok", data } : { kind: "unavailable" };
  }
  return getGuest<GuestBenefitsBusiness>(
    config,
    `guides/${publicId}/benefits/businesses/${businessId}?lang=${lang}`,
    caller,
  );
}

export type TvViewResult =
  | { kind: "ok"; view: TvView }
  | { kind: "unavailable" }
  | { kind: "rate_limited" }
  | { kind: "error" };

/** A TV route: the link in a JSON body, never in the API's path (spec 040 FR-I07). */
async function postTv(
  config: GuideConfig,
  path: "view" | "image",
  link: string,
  caller: GuestCaller,
): Promise<Response | { kind: "unavailable" | "rate_limited" | "error" }> {
  try {
    const response = await fetch(`${config.apiUrl}/api/v1/guest/tv/${path}`, {
      method: "POST",
      headers: { ...guestHeaders(config, caller), "content-type": "application/json" },
      body: JSON.stringify({ link }),
      signal: AbortSignal.timeout(path === "image" ? 8000 : 5000),
    });
    if (response.status === 404 || response.status === 400) return { kind: "unavailable" };
    if (response.status === 429) return { kind: "rate_limited" };
    if (!response.ok) return { kind: "error" };
    return response;
  } catch {
    return { kind: "error" };
  }
}

/** Spec 040 Part I: what the house's TV shows; the fixture guide has no TV. */
export async function fetchTvView(
  config: GuideConfig,
  link: string,
  caller: GuestCaller,
): Promise<TvViewResult> {
  if (config.fixtures) return { kind: "unavailable" };
  const result = await postTv(config, "view", link, caller);
  if (!(result instanceof Response)) return result;
  return { kind: "ok", view: (await result.json()) as TvView };
}

export type TvImageResult =
  | { kind: "ok"; png: ArrayBuffer; setCookie: string | null }
  | { kind: "unavailable" }
  | { kind: "rate_limited" }
  | { kind: "error" };

/** The TV's picture, and the cookie of a screen that paired on this load (FR-I07). */
export async function fetchTvImage(
  config: GuideConfig,
  link: string,
  caller: GuestCaller,
): Promise<TvImageResult> {
  if (config.fixtures) return { kind: "unavailable" };
  const result = await postTv(config, "image", link, caller);
  if (!(result instanceof Response)) return result;
  return {
    kind: "ok",
    png: await result.arrayBuffer(),
    setCookie: result.headers.get("set-cookie"),
  };
}
