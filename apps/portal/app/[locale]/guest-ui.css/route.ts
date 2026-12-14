import { guestCss } from "@guidesk/guest-ui/styles";

/**
 * The guest page's stylesheet for the host's preview frame (spec 032c R1): the same file the
 * guide ships. Its address carries the content hash, so it is cached for a year.
 */
export const dynamic = "force-static";

export function GET(): Response {
  return new Response(guestCss, {
    headers: {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
