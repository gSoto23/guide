import { Injectable } from "@nestjs/common";
import { isShortMapLink } from "@guidesk/domain";

/** Resolves a short map link to the link it redirects to, or null (research R9). */
export abstract class LinkResolver {
  abstract resolve(url: string): Promise<string | null>;
}

const TIMEOUT_MS = 3000;

/**
 * One request to a fixed short-link host, with `redirect: "manual"` and a 3-second timeout. Only
 * the `Location` header is read: no redirect is followed and no body is read, so the request
 * cannot be pointed anywhere else (server-side request forgery).
 */
@Injectable()
export class FetchLinkResolver extends LinkResolver {
  async resolve(url: string): Promise<string | null> {
    if (!isShortMapLink(url)) return null;
    try {
      const response = await fetch(url, {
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
