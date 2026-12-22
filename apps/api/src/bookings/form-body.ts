import type { FastifyInstance, FastifyRequest } from "fastify";

/** The guide's booking page without script (research D3). */
const BOOKING_FORM_PATH = "/api/v1/guest/bookings";
/** Spec 040 FR-I02: «Usar este televisor», the TV page's form (the page has no script). */
const TV_PAIR_FORM_PATH = "/api/v1/guest/tv/pair";
const FORM_PATHS = new Set([BOOKING_FORM_PATH, TV_PAIR_FORM_PATH]);
const FORM_TYPE = "application/x-www-form-urlencoded";
/** A booking form is six short fields; anything larger is not one. */
const FORM_BODY_LIMIT = 4096;

const isForm = (request: FastifyRequest) =>
  (request.headers["content-type"] ?? "").toLowerCase().startsWith(FORM_TYPE);

/** Whether this request is the booking page's form post, which answers with redirects. */
export function isBookingFormPost(request: FastifyRequest): boolean {
  return (
    isForm(request) && request.method === "POST" && request.url.split("?")[0] === BOOKING_FORM_PATH
  );
}

/** A form post to one of the two routes that take one. */
function isFormRoute(request: FastifyRequest): boolean {
  return isForm(request) && request.method === "POST" && FORM_PATHS.has(request.url.split("?")[0]!);
}

/**
 * Form posts reach the booking route and the TV's pairing only (spec 030 research D3). Nest's body parsers stay off
 * (CSRF hardening, T103): this parser is built on `URLSearchParams`, drops empty fields so the
 * page's blank note or hidden selects read as absent, and a hook answers 415 to a form post on any
 * other route, so no JSON endpoint starts accepting them.
 */
export function registerBookingFormBody(fastify: FastifyInstance): void {
  fastify.addHook("onRequest", async (request, reply) => {
    if (!isForm(request) || isFormRoute(request)) return;
    await reply.status(415).header("content-type", "application/problem+json").send({
      type: "https://guidesk.app/problems/unsupported_media_type",
      title: "Unsupported media type",
      status: 415,
      code: "unsupported_media_type",
    });
  });
  fastify.addContentTypeParser(
    FORM_TYPE,
    { parseAs: "string", bodyLimit: FORM_BODY_LIMIT },
    (_request, body, done) => {
      const fields: Record<string, string> = {};
      for (const [key, value] of new URLSearchParams(body as string)) {
        if (value.trim() !== "" && !(key in fields)) fields[key] = value;
      }
      done(null, fields);
    },
  );
}
