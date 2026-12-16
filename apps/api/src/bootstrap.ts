import type { INestApplication } from "@nestjs/common";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AUTH_INSTANCE, type GuideskAuth } from "./auth/auth.js";
import { registerBookingFormBody } from "./bookings/form-body.js";
import { registerAuthRoutes } from "./auth/auth.route.js";
import { createEdgeHook } from "./common/edge-headers.js";
import { API_CONFIG, type ApiConfig } from "./config/config.js";
import type { MediaStoragePort, ObjectStoragePort } from "@guidesk/integrations";
import { registerLocalUploadRoute } from "./uploads/local-upload.controller.js";
import {
  LOCAL_MEDIA_PATH,
  MEDIA_STORAGE,
  registerLocalMediaRoute,
} from "./uploads/media.provider.js";
import { OBJECT_STORAGE } from "./uploads/storage.provider.js";

/** Proxy hops whose X-Forwarded-For entries Fastify trusts when computing request.ip (T103). */
function trustedProxyHops(config: Pick<ApiConfig, "NODE_ENV" | "TRUSTED_PROXY_HOPS">) {
  return config.TRUSTED_PROXY_HOPS ?? (config.NODE_ENV === "production" ? 2 : 1);
}

/**
 * Fastify adapter shared by main.ts and integration tests. Nest's own body parsers are off
 * (`bodyParser: false` at app creation), so only Fastify's JSON and text parsers run and HTML
 * form posts are never parsed into request bodies (CSRF hardening, T103).
 */
export function createFastifyAdapter(
  config: Pick<ApiConfig, "NODE_ENV" | "TRUSTED_PROXY_HOPS">,
): FastifyAdapter {
  const hops = trustedProxyHops(config);
  // Same as Fastify's numeric trustProxy: trust the socket peer and the next hops - 1 entries.
  return new FastifyAdapter({ trustProxy: (_address: string, hop: number) => hop < hops });
}

export const NEST_APP_OPTIONS = { bodyParser: false, bufferLogs: true } as const;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function forbidden(reply: FastifyReply) {
  return reply.status(403).header("content-type", "application/problem+json").send({
    type: "https://guidesk.app/problems/forbidden",
    title: "Forbidden",
    status: 403,
    code: "forbidden",
  });
}

/**
 * Cookie-authenticated state changes must come from the portal's own origin (SEC-11, T103), and
 * guest routes (feature 004 research R2) from the guide's origin only. Browsers send Origin on
 * every non-GET request and Sec-Fetch-Site on modern versions; a mismatch on either is refused.
 * Requests without both (server-to-server tools) carry no browser cookies to abuse. Better Auth
 * applies its own origin check to /api/auth/*.
 */
function createOriginHook(portalUrl: string, guideUrl?: string) {
  const portalOrigin = new URL(portalUrl).origin;
  const guideOrigin = guideUrl ? new URL(guideUrl).origin : undefined;
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (SAFE_METHODS.has(request.method) || request.url.startsWith("/api/auth/")) return;
    const expected = request.url.startsWith(GUEST_PREFIX) ? guideOrigin : portalOrigin;
    const origin = request.headers.origin;
    const site = request.headers["sec-fetch-site"];
    if (origin !== undefined && origin !== expected) {
      await forbidden(reply);
      return;
    }
    if (site !== undefined && site !== "same-origin" && site !== "none") {
      await forbidden(reply);
    }
  };
}

/** Guest routes (feature 004): no member session, reached only through the guide origin. */
const GUEST_PREFIX = "/api/v1/guest/";

/** Response headers for every API response (SEC-04, SEC-11, T103). */
function createSecurityHeadersHook(secure: boolean) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    // The simulated gateway's page brings its own (spec 034b).
    if (!reply.hasHeader("content-security-policy")) {
      reply.header("content-security-policy", "default-src 'none'; frame-ancestors 'none'");
    }
    reply.header("x-frame-options", "DENY");
    // Local-mode media links are signed and expire, like S3 presigned URLs, and the guest guide
    // (another origin) embeds them; every other response stays same-origin (feature 016).
    reply.header(
      "cross-origin-resource-policy",
      request.url.startsWith(LOCAL_MEDIA_PATH) ? "cross-origin" : "same-origin",
    );
    if (!reply.hasHeader("cache-control")) reply.header("cache-control", "no-store");
    if (secure) {
      reply.header("strict-transport-security", "max-age=63072000; includeSubDomains; preload");
    }
  };
}

/** Shared setup for main.ts and integration tests: prefix, edge hook, and auth routes. */
export function configureApp(app: NestFastifyApplication | INestApplication): void {
  const fastifyApp = app as NestFastifyApplication;
  const config = fastifyApp.get<ApiConfig>(API_CONFIG);
  const auth = fastifyApp.get<GuideskAuth>(AUTH_INSTANCE);
  const fastify = fastifyApp.getHttpAdapter().getInstance();

  fastifyApp.setGlobalPrefix("api");
  fastify.addHook(
    "onRequest",
    createEdgeHook({
      secret: config.EDGE_SHARED_SECRET,
      enforce: config.NODE_ENV === "production",
    }),
  );
  fastify.addHook("onRequest", createOriginHook(config.PORTAL_URL, config.GUIDE_URL));
  fastify.addHook("onSend", createSecurityHeadersHook(config.PORTAL_URL.startsWith("https://")));
  registerBookingFormBody(fastify);
  registerAuthRoutes(fastify, auth, config.PORTAL_URL);
  registerLocalUploadRoute(fastify, fastifyApp.get<ObjectStoragePort>(OBJECT_STORAGE));
  registerLocalMediaRoute(fastify, fastifyApp.get<MediaStoragePort>(MEDIA_STORAGE));
}
