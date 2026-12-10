import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { adminPathLocale, hideAdminPage } from "./lib/admin-door";
import { contentSecurityPolicy, isPickerPath, mediaOriginOf, uploadOriginsOf } from "./lib/csp";
import { validateLinkTarget } from "./lib/provider/validate-link";
import { signInEntryCookie } from "./lib/sign-in-entry";
import { routing } from "./i18n/routing";

const handleI18nRouting = createMiddleware(routing);

// Locale detection: URL prefix, then cookie, then Accept-Language (research R13).
export default async function proxy(request: NextRequest) {
  // The guest's QR (spec 029 R12): straight to the result page in the person's language.
  const validate = validateLinkTarget(
    request.nextUrl.pathname,
    request.cookies.get("NEXT_LOCALE")?.value,
    request.headers.get("accept-language"),
  );
  if (validate) {
    const redirect = NextResponse.redirect(new URL(validate, request.url));
    // The code is in the URL (B-06): no Referer from here.
    redirect.headers.set("Referrer-Policy", "no-referrer");
    return redirect;
  }
  const nonce = btoa(crypto.randomUUID());
  const https =
    request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const csp = contentSecurityPolicy(
    nonce,
    process.env.NODE_ENV === "development",
    https,
    mediaOriginOf(process.env.MEDIA_ORIGIN),
    uploadOriginsOf(process.env.UPLOAD_ORIGINS),
    isPickerPath(request.nextUrl.pathname),
  );
  // next-intl forwards the request headers to rendering, where Next.js picks up the nonce.
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", csp);
  // Spec 027 research R2: the admin pages answer 404 from the server to the signed out and to
  // non-staff, rendered as an unknown path so the page and the status match it.
  const adminLocale = adminPathLocale(request.nextUrl.pathname);
  if (adminLocale && (await hideAdminPage(request.headers.get("cookie"), process.env.PORTAL_URL))) {
    const unknown = new URL(`/${adminLocale}/__not-found`, request.url);
    const hidden = NextResponse.rewrite(unknown, { request: { headers: request.headers } });
    hidden.headers.set("content-security-policy", csp);
    return hidden;
  }
  const response = handleI18nRouting(request);
  response.headers.set("content-security-policy", csp);
  // Spec 029 FR-003: the sign-in page the person opened, never a prefetch of it.
  const entry = signInEntryCookie(request.nextUrl.pathname, https);
  const prefetch =
    request.headers.has("next-router-prefetch") ||
    (request.headers.get("sec-purpose") ?? request.headers.get("purpose") ?? "").includes(
      "prefetch",
    );
  if (entry && !prefetch) response.headers.append("set-cookie", entry);
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
