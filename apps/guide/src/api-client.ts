import type {
  BenefitsScope,
  GuestBenefits,
  GuestBenefitsBusiness,
  GuestExtras,
  GuestGuide,
} from "@guidesk/contracts";
import type { GuideConfig } from "./config.js";
import {
  fixtureBenefits,
  fixtureBenefitsBusiness,
  fixtureExtras,
  fixtureGuide,
} from "./fixtures/guide.js";

export type GuideResult =
  | { kind: "ok"; guide: GuestGuide }
  | { kind: "unavailable" }
  | { kind: "rate_limited" }
  | { kind: "error" };

/** Reads the public guide from the API's guest route (contracts/http-api.md). */
export async function fetchGuide(
  config: GuideConfig,
  publicId: string,
  lang: "es" | "en",
  forwardedFor?: string,
): Promise<GuideResult> {
  if (config.fixtures) {
    const guide = fixtureGuide(publicId, lang);
    return guide ? { kind: "ok", guide } : { kind: "unavailable" };
  }
  try {
    const response = await fetch(`${config.apiUrl}/api/v1/guest/guides/${publicId}?lang=${lang}`, {
      headers: {
        accept: "application/json",
        ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
        ...(config.edgeSecret ? { "x-guidesk-edge": config.edgeSecret } : {}),
      },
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

/** A public guest route on the API, for server-side rendering. */
async function getPublic<T>(
  config: GuideConfig,
  path: string,
  forwardedFor?: string,
): Promise<Fetched<T>> {
  try {
    const response = await fetch(`${config.apiUrl}/api/v1/guest/${path}`, {
      headers: {
        accept: "application/json",
        ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
        ...(config.edgeSecret ? { "x-guidesk-edge": config.edgeSecret } : {}),
      },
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
  forwardedFor?: string,
): Promise<ExtrasResult> {
  if (config.fixtures) {
    const extras = fixtureExtras(publicId, lang);
    return extras ? { kind: "ok", extras } : { kind: "unavailable" };
  }
  const result = await getPublic<GuestExtras>(
    config,
    `guides/${publicId}/extras?lang=${lang}`,
    forwardedFor,
  );
  return result.kind === "ok" ? { kind: "ok", extras: result.data } : result;
}

/** Spec 028: the zone's businesses and the property link's code (contracts/api.md). */
export async function fetchBenefits(
  config: GuideConfig,
  publicId: string,
  lang: "es" | "en",
  view: { scope: BenefitsScope; category: "food" | "tours" | "souvenirs" | null; page: number },
  forwardedFor?: string,
): Promise<Fetched<GuestBenefits>> {
  if (config.fixtures) {
    const data = fixtureBenefits(publicId, lang, view);
    return data ? { kind: "ok", data } : { kind: "unavailable" };
  }
  const query = new URLSearchParams({ lang, scope: String(view.scope) });
  if (view.category) query.set("category", view.category);
  if (view.page > 1) query.set("page", String(view.page));
  return getPublic<GuestBenefits>(config, `guides/${publicId}/benefits?${query}`, forwardedFor);
}

/** Spec 028: one business of the zone, with its photos, hours and souvenirs. */
export async function fetchBenefitsBusiness(
  config: GuideConfig,
  publicId: string,
  businessId: string,
  lang: "es" | "en",
  forwardedFor?: string,
): Promise<Fetched<GuestBenefitsBusiness>> {
  if (config.fixtures) {
    const data = fixtureBenefitsBusiness(publicId, businessId, lang);
    return data ? { kind: "ok", data } : { kind: "unavailable" };
  }
  return getPublic<GuestBenefitsBusiness>(
    config,
    `guides/${publicId}/benefits/businesses/${businessId}?lang=${lang}`,
    forwardedFor,
  );
}
