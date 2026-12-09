import { Injectable } from "@nestjs/common";
import { isShortMapLink } from "@guidesk/domain";

/** Resolves a short map link to the link it redirects to, or null (research R9). */
export abstract class LinkResolver {
  abstract resolve(url: string): Promise<string | null>;
}

const TIMEOUT_MS = 3000;

/**
 * The URL to request: a fixed short-link origin followed by the link's path and query, so the host
 * never comes from the host's input (server-side request forgery, CodeQL js/request-forgery).
 */
export function shortLinkRequestUrl(text: string): string | null {
  if (!isShortMapLink(text)) return null;
  const { hostname, pathname, search } = new URL(text.trim());
  const rest = `${pathname}${search}`.slice(1);
  if (hostname === "maps.app.goo.gl") return `https://maps.app.goo.gl/${rest}`;
  if (hostname === "goo.gl") return `https://goo.gl/${rest}`;
  return null;
}

/**
 * One request to a fixed short-link origin, with `redirect: "manual"` and a 3-second timeout. Only
 * the `Location` header is read: no redirect is followed and no body is read.
 */
@Injectable()
export class FetchLinkResolver extends LinkResolver {
  async resolve(url: string): Promise<string | null> {
    const target = shortLinkRequestUrl(url);
    if (!target) return null;
    try {
      const response = await fetch(target, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept: "text/html" },
      });
      void response.body?.cancel();
      if (response.status < 300 || response.status >= 400) return null;
      return response.headers.get("location");
    } catch {
      return null;
    }
  }
}
