import { type ArgumentsHost, Catch } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ApiProblem } from "../common/problem.js";
import { ProblemFilter } from "../common/problem.filter.js";
import { isBookingFormPost } from "./form-body.js";

const PUBLIC_ID = /^[a-z2-7]{26}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Refusals the booking page shows as text after a form post; anything else answers as JSON. */
const PAGE_ERRORS = new Set([401, 403, 404, 409, 422, 429]);

/**
 * The booking page's form post (spec 030 research D3) gets its refusals as a 303 back to the page
 * with `?error={code}` (and `&until=` for a date outside the code), whether the route, its query
 * or the guest interceptor's per-address limit refused it. Everything else, and every JSON call,
 * answers as problem JSON.
 */
@Catch()
export class BookingFormFilter extends ProblemFilter {
  override catch(exception: unknown, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<FastifyRequest>();
    const page = isBookingFormPost(request) ? bookingPagePath(request.body, request.query) : null;
    if (!page || !(exception instanceof ApiProblem) || !PAGE_ERRORS.has(exception.getStatus())) {
      super.catch(exception, host);
      return;
    }
    // «Hasta el {fecha}» on the page: the last day, a date the API computed.
    const lastDay = exception.extra.details?.lastDay;
    const until = typeof lastDay === "string" ? `&until=${lastDay}` : "";
    void host
      .switchToHttp()
      .getResponse<FastifyReply>()
      .redirect(`${page}?error=${exception.code}${until}`, 303);
  }
}

/**
 * The guide's booking page the form came from, from the posted ids once they check out, so the
 * redirect never carries anything the page didn't send; null when they don't. A language other
 * than English reads as Spanish, the guide's default.
 */
function bookingPagePath(body: unknown, query: unknown): string | null {
  const { publicId, businessId } = (body ?? {}) as Record<string, unknown>;
  if (typeof publicId !== "string" || !PUBLIC_ID.test(publicId)) return null;
  if (typeof businessId !== "string" || !UUID.test(businessId)) return null;
  const lang = ((query ?? {}) as Record<string, unknown>).lang === "en" ? "en" : "es";
  return `/g/${publicId}/${lang}/benefits/${businessId}/book`;
}
