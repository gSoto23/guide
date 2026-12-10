import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import {
  BOOKING_LINK_ROUTE,
  CODE_ROUTES,
  permissionsPolicy,
  PICKER_ROUTES,
  PURCHASE_ROUTE,
} from "./lib/permissions";
import { removedRouteRedirects } from "./lib/redirects";

// Locally, settings such as API_PROXY_URL live in the repository's .env (README). Variables already
// in the environment win, and CI and AWS have no such file.
try {
  process.loadEnvFile(path.resolve(process.cwd(), "../../.env"));
} catch {
  // No .env: use the environment as it is.
}

// Precompiled ICU messages keep the message parser out of the browser bundle (T101).
const withNextIntl = createNextIntlPlugin({
  requestConfig: "./i18n/request.ts",
  experimental: {
    messages: {
      path: "../../packages/i18n/messages",
      format: "json",
      locales: ["es", "en"],
      precompile: true,
    },
  },
});

// In AWS, CloudFront routes /api/* to the API load balancer (ADR-0009, research R2). Locally,
// API_PROXY_URL (for example http://localhost:4000) makes Next.js forward /api/* the same way,
// so the browser always talks to one origin and cookies stay host-only.
const apiProxy = process.env.API_PROXY_URL;

const production = process.env.NODE_ENV === "production";

/** Headers for every portal response (SEC-11, security review T103). The CSP is set in proxy.ts. */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: permissionsPolicy() },
  ...(production
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The interview records voice notes (feature 003 FR-037): the microphone, on that page only.
      // A later rule with the same key wins.
      {
        source: "/:locale/properties/:propertyId/guide/interview",
        headers: [{ key: "Permissions-Policy", value: permissionsPolicy({ microphone: true }) }],
      },
      // Spec 026 (research R10): «Usar mi ubicación» in the pin picker, on its two pages only.
      ...PICKER_ROUTES.map((source) => ({
        source,
        headers: [{ key: "Permissions-Policy", value: permissionsPolicy({ geolocation: true }) }],
      })),
      // Spec 029 (C18): no location, no purchase; the provider panel's purchase page only.
      {
        source: PURCHASE_ROUTE,
        headers: [{ key: "Permissions-Policy", value: permissionsPolicy({ geolocation: true }) }],
      },
      // Spec 029 (B-06): a benefit code in the URL never leaves in a Referer.
      { source: CODE_ROUTES, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      // Spec 030 (research D2): nor does a booking link's token.
      { source: BOOKING_LINK_ROUTE, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  // Routes removed by spec 025 go to their nearest living page until each entry's end date.
  async redirects() {
    return removedRouteRedirects();
  },
  ...(apiProxy
    ? {
        async rewrites() {
          return [{ source: "/api/:path*", destination: `${apiProxy}/api/:path*` }];
        },
      }
    : {}),
};

export default withNextIntl(nextConfig);
