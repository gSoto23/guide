import {
  BOOKING_LEAD_MINUTES,
  BOOKING_RATE_LIMITS,
  bookingDeadlines,
  bookingTimes,
  todayIn,
  type BookingDeadlines,
  type BookingWindow,
  type BusinessHours,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import type { RateLimitService } from "../common/rate-limit.service.js";

export interface BookingSlotInput {
  hours: BusinessHours;
  timeZone: string;
  /** The code's first and last valid days. */
  window: BookingWindow;
  date: string;
  time: string | null;
  now: Date;
}

/**
 * 422 for a field the business asks that the request left out, or one it doesn't ask (FR-005),
 * every such field in one answer. The proposal sends no party, so it passes no `party`.
 */
export function checkAskedFields(
  asked: { time: boolean; party?: boolean },
  sent: { time: boolean; party?: boolean },
): void {
  const fields: Record<string, string[]> = {};
  if (asked.time !== sent.time) fields.time = [asked.time ? "required" : "not_asked"];
  if (asked.party !== undefined && asked.party !== sent.party) {
    fields.party = [asked.party ? "required" : "not_asked"];
  }
  if (Object.keys(fields).length > 0) {
    throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", { fields });
  }
}

/**
 * A date and time a booking may take (spec 030 FR-005, research D4 and D5): the guest's request and
 * the business's «Proponer otra hora» pass the same checks, in the contract's order, after
 * `checkAskedFields`. Answers the deadlines, or throws 409 `date_outside_code` (with the last day),
 * `closed_then` or `too_soon`.
 */
export function bookingSlot(input: BookingSlotInput): BookingDeadlines {
  const { hours, timeZone, window, date, time, now } = input;
  const outside = () =>
    new ApiProblem(409, "date_outside_code", undefined, { details: { lastDay: window.lastDay } });
  if (date < todayIn(timeZone, now) || date < window.firstDay || date > window.lastDay) {
    throw outside();
  }
  const deadlines = bookingDeadlines(hours, date, time, timeZone);
  if (!deadlines) throw new ApiProblem(409, "closed_then");
  const tooSoon = deadlines.answerBy.getTime() < now.getTime() + BOOKING_LEAD_MINUTES * 60_000;
  if (time !== null && !bookingTimes(hours, date, window, now, timeZone).includes(time)) {
    // A step of that day's hours that isn't offered: too close to now, or past the code's end.
    throw tooSoon ? new ApiProblem(409, "too_soon") : outside();
  }
  if (tooSoon) throw new ApiProblem(409, "too_soon");
  return deadlines;
}

type BookingRateLimit = (typeof BOOKING_RATE_LIMITS)[keyof typeof BOOKING_RATE_LIMITS];

/** One of the booking rate limits (research D10), 429 with `Retry-After` past it. */
export async function consumeBookingLimit(
  rateLimit: RateLimitService,
  key: string,
  rule: BookingRateLimit,
): Promise<void> {
  const limit = await rateLimit.consume(key, rule.max, rule.windowSeconds);
  if (!limit.allowed) {
    throw new ApiProblem(429, "rate_limited", undefined, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }
}
