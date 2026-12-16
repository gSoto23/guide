import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { fetchBenefits, fetchBenefitsBusiness, fetchExtras, fetchGuide } from "./api-client.js";
import type { Assets } from "./assets.js";
import type { PageChrome } from "./components/layout.js";
import type { GuideConfig } from "./config.js";
import { bookingFormHeaders, CACHE, contentSecurityPolicy, securityHeaders } from "./headers.js";
import { isGuestLocale, preferredLocale, translator, type GuestLocale } from "./i18n.js";
import { ExtraPage, ExtrasPage, findExtra } from "./pages/extras-pages.js";
import { drawsMap, hasArrival } from "@guidesk/guest-ui";
import {
  benefitsBase,
  BenefitsPage,
  BenefitsResults,
  businessDrawsMap,
  BusinessPage,
  benefitsViewOf,
  CodePage,
  PointsPage,
  RedeemPage,
} from "./pages/benefits-pages.js";
import { BookingPage } from "./pages/booking-page.js";
import {
  ArrivalPage,
  EmergencyPage,
  HomePage,
  SectionPage,
  type GuidePageInput,
} from "./pages/guide-pages.js";
import {
  ExchangePage,
  OfflinePage,
  RateLimitedPage,
  RootPage,
  UnavailablePage,
} from "./pages/simple-pages.js";

/**
 * The guest app (feature 004 contracts/guide-web.md): a web-standard Request → Response handler
 * shared by the local Node server and the Lambda adapter. Pages are server-rendered React with
 * no hydration (research R3).
 */
const LANGUAGE_COOKIE = "guidesk_lang";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Spec 028: Canjear puntos shows the six nearest souvenir shops of the house's country. */
const REDEEM_SHOPS = 6;
const CONTENT_TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

/**
 * Spec 025 FR-012, FR-013: guide pages that were removed, with their own subpaths. Each answers
 * with a temporary redirect until its end date; a test fails once the date has passed, so the
 * entry is deleted.
 */
export const REMOVED_GUIDE_ROUTES = [
  // Feature 009 Explore and one experience: Benefits takes its place (spec 028 US2 scenario 11),
  // which sends the guest home where the zone has no Benefits.
  { segment: "explore", until: "2027-03-08", to: "/benefits" },
] as const;

const removedRoute = (segment: string) =>
  REMOVED_GUIDE_ROUTES.find((route) => route.segment === segment);

export interface HandlerDeps {
  config: GuideConfig;
  assets: Assets;
}

function readCookie(header: string | null, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

export function createHandler({ config, assets }: HandlerDeps) {
  const security = securityHeaders(config);

  const respond = (
    body: BodyInit | null,
    status: number,
    headers: Record<string, string>,
  ): Response => new Response(body, { status, headers: { ...security, ...headers } });

  const html = (
    element: ReactElement,
    status: number,
    cache: string,
    extra: Record<string, string> = {},
  ): Response =>
    respond(`<!doctype html>${renderToString(element)}`, status, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": cache,
      ...extra,
    });

  const chrome = (locale: GuestLocale): PageChrome => ({
    t: translator(locale),
    locale,
    assets,
    // Spec 036b FR-024: the portal then shows a header without host sign-up links.
    privacyHref: `${config.portalUrl}/${locale}/privacy?from=guide`,
    portalUrl: config.portalUrl,
    ...(config.guideUrl ? { guideUrl: config.guideUrl } : {}),
  });

  const requestLocale = (request: Request): GuestLocale => {
    const cookie = readCookie(request.headers.get("cookie"), LANGUAGE_COOKIE);
    if (isGuestLocale(cookie)) return cookie;
    return preferredLocale(request.headers.get("accept-language")) ?? "es";
  };

  const unavailable = (locale: GuestLocale) =>
    html(<UnavailablePage {...chrome(locale)} />, 404, CACHE.unavailable);

  async function staticFile(relative: string, cache: string): Promise<Response> {
    const path = normalize(join(assets.publicDir, relative));
    if (!path.startsWith(normalize(assets.publicDir))) return respond(null, 404, {});
    try {
      const body = await readFile(path);
      return respond(body, 200, {
        "content-type": CONTENT_TYPES[extname(path)] ?? "application/octet-stream",
        "cache-control": cache,
      });
    } catch {
      return respond("Not found", 404, {
        "content-type": "text/plain",
        "cache-control": CACHE.noStore,
      });
    }
  }

  /**
   * A browser replaces an installed worker only when the script's bytes change, and the worker
   * keeps the policy its script came with. So the script carries a stamp of that policy: a change
   * to it (the code or the media hosts) ships a new worker to every installed guide. After #112
   * changed only the header, installed guides kept `connect-src 'self'` and lost their photos
   * (031b T034, 2026-12-15).
   */
  const workerStamp = `// policy ${createHash("sha256")
    .update(contentSecurityPolicy(config))
    .digest("hex")
    .slice(0, 16)}\n`;

  async function serviceWorker(): Promise<Response> {
    const file = await staticFile("sw.js", CACHE.revalidate);
    if (file.status !== 200) return file;
    return respond(workerStamp + (await file.text()), 200, {
      "content-type": file.headers.get("content-type") ?? "",
      "cache-control": CACHE.revalidate,
    });
  }

  function manifest(locale: GuestLocale): Response {
    const t = translator(locale);
    return respond(
      JSON.stringify({
        name: t("root.title"),
        short_name: "Guidesk",
        start_url: "/",
        display: "standalone",
        background_color: "#F2F2F7",
        theme_color: "#F2F2F7",
        icons: [
          { src: assets.icons.icon192, sizes: "192x192", type: "image/png" },
          { src: assets.icons.icon512, sizes: "512x512", type: "image/png" },
          {
            src: assets.icons.maskable512,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      }),
      200,
      { "content-type": "application/manifest+json", "cache-control": CACHE.day },
    );
  }

  const failed = (lang: GuestLocale, kind: "unavailable" | "rate_limited" | "error") =>
    kind === "unavailable"
      ? unavailable(lang)
      : html(
          <RateLimitedPage {...chrome(lang)} />,
          kind === "rate_limited" ? 429 : 503,
          CACHE.noStore,
        );

  /**
   * Spec 028: Benefits (G4) and its code page, Mis puntos, Canjear puntos, one business (G5) and its
   * code page. Shared-cacheable like every guide page; the stay link's script fills its own code and points.
   */
  async function benefitsPage(
    request: Request,
    input: GuidePageInput,
    parts: string[],
    params: URLSearchParams,
  ): Promise<Response> {
    const { guide, locale } = input;
    const home = respond(null, 302, {
      location: `/g/${guide.publicId}/${locale}`,
      "cache-control": CACHE.guide,
    });
    if (!guide.benefits) return home;
    const forwardedFor = request.headers.get("x-forwarded-for") ?? undefined;
    const [sub, leaf] = parts;
    if (sub === "points" && !leaf) return html(<PointsPage {...input} />, 200, CACHE.guide);
    if (sub && sub !== "redeem" && sub !== "code") {
      if (!UUID.test(sub) || (leaf && leaf !== "code" && leaf !== "book")) {
        return unavailable(locale);
      }
      const loaded = await fetchBenefitsBusiness(config, guide.publicId, sub, locale, forwardedFor);
      if (loaded.kind === "unavailable") {
        return respond(null, 302, {
          location: `/g/${guide.publicId}/${locale}/benefits`,
          "cache-control": CACHE.guide,
        });
      }
      if (loaded.kind !== "ok") return failed(locale, loaded.kind);
      const business = loaded.data;
      if (leaf === "code") {
        return html(
          <CodePage {...input} code={business.propertyLinkCode} business={business} />,
          200,
          CACHE.guide,
        );
      }
      if (leaf === "book") {
        const booking = business.booking;
        if (!booking) {
          return respond(null, 302, {
            location: `/g/${guide.publicId}/${locale}/benefits/${business.id}`,
            "cache-control": CACHE.guide,
          });
        }
        return html(
          <BookingPage
            {...input}
            business={{ ...business, booking }}
            error={params.get("error")}
            until={params.get("until")}
          />,
          200,
          CACHE.guide,
          bookingFormHeaders(config),
        );
      }
      // Spec 026 (R6): the map frame's origin only on a page that draws it; spec 030: the booking
      // form's headers on a page that carries the form (its sheet).
      const mapFrame = businessDrawsMap(business, config.mapsKey);
      const headers: Record<string, string> = business.booking
        ? bookingFormHeaders(config, { mapFrame })
        : mapFrame
          ? { "content-security-policy": contentSecurityPolicy(config, { mapFrame: true }) }
          : {};
      return html(<BusinessPage {...input} business={business} />, 200, CACHE.guide, headers);
    }
    if (leaf) return unavailable(locale);
    // Canjear puntos lists the nearest souvenir shops in the house's country; G4's code page (V1-09,
    // «Mostrar el QR en caja» without script) needs only the list's code.
    const view =
      sub === "redeem"
        ? { scope: "country" as const, category: "souvenirs" as const, page: 1 }
        : benefitsViewOf(params);
    const list = await fetchBenefits(config, guide.publicId, locale, view, forwardedFor);
    // The guide said Benefits but the list is gone (the last business left meanwhile): home.
    if (list.kind === "unavailable") return home;
    if (list.kind !== "ok") return failed(locale, list.kind);
    if (!sub && params.get("part") === "list") {
      // Spec 036b FR-005: the list alone, for the page script to swap in; same checks and cache.
      return respond(
        renderToString(
          <BenefitsResults
            benefits={list.data}
            base={benefitsBase(guide, locale)}
            t={input.t}
            locale={locale}
          />,
        ),
        200,
        { "content-type": "text/html; charset=utf-8", "cache-control": CACHE.guide },
      );
    }
    if (!sub) return html(<BenefitsPage {...input} benefits={list.data} />, 200, CACHE.guide);
    if (sub === "code") {
      return html(<CodePage {...input} code={list.data.propertyLinkCode} />, 200, CACHE.guide);
    }
    const shops = await Promise.all(
      (list.data.groups[0]?.businesses ?? [])
        .slice(0, REDEEM_SHOPS)
        .map((business) =>
          fetchBenefitsBusiness(config, guide.publicId, business.id, locale, forwardedFor),
        ),
    );
    for (const shop of shops) {
      if (shop.kind === "rate_limited" || shop.kind === "error") return failed(locale, shop.kind);
    }
    return html(
      <RedeemPage
        {...input}
        shops={shops.flatMap((shop) => (shop.kind === "ok" ? [shop.data] : []))}
      />,
      200,
      CACHE.guide,
    );
  }

  async function guidePage(
    request: Request,
    publicId: string,
    lang: string,
    rest: string | undefined,
    detail?: string,
    benefitsParts: string[] = [],
    params: URLSearchParams = new URLSearchParams(),
  ): Promise<Response> {
    if (!isGuestLocale(lang)) return unavailable(requestLocale(request));
    const result = await fetchGuide(
      config,
      publicId,
      lang,
      request.headers.get("x-forwarded-for") ?? undefined,
    );
    if (result.kind === "unavailable") return unavailable(lang);
    if (result.kind === "rate_limited") {
      return html(<RateLimitedPage {...chrome(lang)} />, 429, CACHE.noStore);
    }
    if (result.kind === "error") {
      return html(<RateLimitedPage {...chrome(lang)} />, 503, CACHE.noStore);
    }
    const guide = result.guide;
    if (guide.language !== lang) {
      // A language the guide does not publish: its primary language (FR-013), keeping the
      // Benefits view's distance, category and page (spec 028 FR-011a).
      const view = new URLSearchParams();
      if (rest === "benefits") {
        for (const key of ["r", "c", "p"]) {
          const value = params.get(key);
          if (value !== null) view.set(key, value);
        }
      }
      const query = view.size > 0 ? `?${view.toString()}` : "";
      return respond(null, 302, {
        location: `/g/${publicId}/${guide.language}${[rest, detail, ...benefitsParts]
          .filter(Boolean)
          .map((part) => `/${part}`)
          .join("")}${query}`,
        "cache-control": CACHE.guide,
      });
    }
    const input = { ...chrome(lang), guide, mapsKey: config.mapsKey };
    if (rest === "benefits") return benefitsPage(request, input, benefitsParts, params);
    if (rest === "extras") {
      // Feature 008: the host's extras and one extra (screens G-08, G-09, research R6).
      if (!guide.extras.visible) {
        return respond(null, 302, {
          location: `/g/${publicId}/${lang}`,
          "cache-control": CACHE.guide,
        });
      }
      const loaded = await fetchExtras(
        config,
        publicId,
        lang,
        request.headers.get("x-forwarded-for") ?? undefined,
      );
      if (loaded.kind === "unavailable") return unavailable(lang);
      if (loaded.kind !== "ok") {
        return html(
          <RateLimitedPage {...chrome(lang)} />,
          loaded.kind === "rate_limited" ? 429 : 503,
          CACHE.noStore,
        );
      }
      if (!detail) return html(<ExtrasPage {...input} extras={loaded.extras} />, 200, CACHE.guide);
      const extra = UUID.test(detail) ? findExtra(loaded.extras, detail) : null;
      if (!extra) {
        return respond(null, 302, {
          location: `/g/${publicId}/${lang}/extras`,
          "cache-control": CACHE.guide,
        });
      }
      return html(<ExtraPage {...input} extras={loaded.extras} extra={extra} />, 200, CACHE.guide);
    }
    if (detail) return unavailable(lang);
    if (!rest) {
      // Spec 026 (R6): the map frame's origin is allowed only on a home that draws it.
      const frame: Record<string, string> = drawsMap(guide, config.mapsKey)
        ? { "content-security-policy": contentSecurityPolicy(config, { mapFrame: true }) }
        : {};
      return html(<HomePage {...input} />, 200, CACHE.guide, frame);
    }
    if (rest === "emergency") return html(<EmergencyPage {...input} />, 200, CACHE.guide);
    if (rest === "arrival") {
      // Spec 036b FR-036: the rows' page; nothing to show sends the guest home.
      if (!hasArrival(guide)) {
        return respond(null, 302, {
          location: `/g/${guide.publicId}/${lang}`,
          "cache-control": CACHE.guide,
        });
      }
      const frame: Record<string, string> = drawsMap(guide, config.mapsKey)
        ? { "content-security-policy": contentSecurityPolicy(config, { mapFrame: true }) }
        : {};
      return html(<ArrivalPage {...input} />, 200, CACHE.guide, frame);
    }
    if (UUID.test(rest) && guide.sections.some((section) => section.id === rest)) {
      return html(<SectionPage {...input} sectionId={rest} />, 200, CACHE.guide);
    }
    return unavailable(lang);
  }

  return async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return respond(null, 405, { allow: "GET, HEAD", "cache-control": CACHE.noStore });
    }
    const path = url.pathname;
    const parts = path.split("/").filter(Boolean);
    if (path === "/")
      return html(<RootPage {...chrome(requestLocale(request))} />, 200, CACHE.hour);
    if (path === "/offline") {
      return html(<OfflinePage {...chrome(requestLocale(request))} />, 200, CACHE.day);
    }
    if (path === "/manifest.webmanifest") return manifest(requestLocale(request));
    if (path === "/sw.js") return serviceWorker();
    if (parts[0] === "assets" && parts.length === 2) {
      return staticFile(`assets/${parts[1]}`, CACHE.immutable);
    }
    if (parts[0] === "icons" && parts.length === 2)
      // Spec 036b FR-041: the old fixed names are checked on every use, so they never go stale.
      return staticFile(`icons/${parts[1]}`, CACHE.revalidate);
    if (parts[0] === "s" && parts.length === 2) {
      return html(<ExchangePage {...chrome(requestLocale(request))} />, 200, CACHE.noStore);
    }
    if (parts[0] === "g" && parts.length === 2) {
      return respond(null, 302, {
        location: `/g/${parts[1]}/${requestLocale(request)}`,
        "cache-control": CACHE.private,
      });
    }
    const gone = parts[0] === "g" && (parts.length === 4 || parts.length === 5);
    const route = gone ? removedRoute(parts[3]!) : undefined;
    if (route) {
      // Spec 025 FR-012: built from the path only (never the query).
      return respond(null, 302, {
        location: `/g/${parts[1]}/${parts[2]}${route.to}`,
        "cache-control": CACHE.guide,
      });
    }
    // Spec 028: `/benefits`, `/benefits/{points|redeem|code|businessId}` and a business's
    // `/benefits/{businessId}/code`.
    if (parts[0] === "g" && parts[3] === "benefits" && parts.length <= 6) {
      return guidePage(
        request,
        parts[1]!,
        parts[2]!,
        parts[3],
        undefined,
        parts.slice(4),
        url.searchParams,
      );
    }
    if (parts[0] === "g" && (parts.length === 3 || parts.length === 4)) {
      return guidePage(request, parts[1]!, parts[2]!, parts[3]);
    }
    // Feature 008: one extra, `/g/{publicId}/{lang}/extras/{id}`.
    if (parts[0] === "g" && parts.length === 5 && parts[3] === "extras") {
      return guidePage(request, parts[1]!, parts[2]!, parts[3], parts[4]);
    }
    return unavailable(requestLocale(request));
  };
}
