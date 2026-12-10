import { and, inArray, lte } from "drizzle-orm";
import { booking, type Database } from "@guidesk/db";
import { JOB_QUEUES, movableFrom } from "@guidesk/domain";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Bookings nobody answered in time, every minute (spec 030 research D7, SC-005): pending and
 * proposed bookings past `answer_by` become `unconfirmed`, as the system. Reads already show them
 * as unconfirmed before this runs, so nobody answers one in that minute.
 */
export const BOOKING_TICK_CRON = "* * * * *";

export interface BookingTickDeps {
  db: Database;
  now?: () => Date;
  span?: JobSpanDeps;
}

export interface BookingTickReport {
  unconfirmed: number;
}

export async function runBookingTick(deps: BookingTickDeps): Promise<BookingTickReport> {
  const now = deps.now?.() ?? new Date();
  // One statement on the system handle: `booking_guard` stamps the system as the actor and
  // `booking_log` writes one event per booking.
  const moved = await deps.db
    .update(booking)
    .set({ status: "unconfirmed" })
    .where(
      and(
        inArray(booking.status, movableFrom("unconfirmed", "system")),
        lte(booking.answerBy, now),
      ),
    )
    .returning({ id: booking.id });
  return { unconfirmed: moved.length };
}

/** The pg-boss handler: one span per run with counts only (constitution VIII). */
export function createBookingTickHandler(deps: BookingTickDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.bookingTick },
      async (span) => {
        const report = await runBookingTick(deps);
        span.set({ "job.outcome": "completed", "bookings.unconfirmed": report.unconfirmed });
      },
      deps.span,
    );
  };
}
