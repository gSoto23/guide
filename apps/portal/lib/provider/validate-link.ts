import { DEFAULT_LOCALE, LOCALES } from "@guidesk/i18n";

const VALIDATE_LINK = /^\/v\/([A-Za-z0-9-]{1,40})\/?$/;
const BOOKING_LINK = /^\/r\/([A-Za-z0-9_-]{43})\/?$/;

function knownLocale(tag: string | undefined): string | undefined {
  return LOCALES.find((locale) => locale === tag);
}

/** The `NEXT_LOCALE` cookie, then the best `Accept-Language` match, then the default. */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null): string {
  const fromCookie = knownLocale(cookie);
  if (fromCookie) return fromCookie;
  const tags = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag = "", ...params] = part.trim().split(";");
      const quality = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
      return {
        language: tag.toLowerCase().split("-")[0],
        q: quality ? Number(quality.slice(2)) : 1,
      };
    })
    .filter((entry) => entry.language && entry.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const entry of tags) {
    const locale = knownLocale(entry.language);
    if (locale) return locale;
  }
  return DEFAULT_LOCALE;
}

/**
 * The guest's QR opens `/v/{code}` with no locale (spec 028); the panel's result page lives under
 * the locale (spec 029 research R12). Null for any other path.
 */
export function validateLinkTarget(
  pathname: string,
  cookie: string | undefined,
  acceptLanguage: string | null,
): string | null {
  const match = VALIDATE_LINK.exec(pathname);
  if (!match) return null;
  return `/${pickLocale(cookie, acceptLanguage)}/provider/validate/${match[1]}`;
}

/**
 * The booking link of the WhatsApp message opens `/r/{token}` with no locale (spec 030 research
 * D2); the panel's link page resolves it under the locale. Null for any other path.
 */
export function bookingLinkTarget(
  pathname: string,
  cookie: string | undefined,
  acceptLanguage: string | null,
): string | null {
  const match = BOOKING_LINK.exec(pathname);
  if (!match) return null;
  return `/${pickLocale(cookie, acceptLanguage)}/provider/bookings/link/${match[1]}`;
}
