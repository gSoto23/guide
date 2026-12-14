import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { booking, type Database } from "@guidesk/db";
import { JOB_QUEUES, movableFrom } from "@guidesk/domain";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Bookings nobody answered in time, every minute (spec 030 research D7, SC-005): pending and
 * proposed bookings past `answer_by` become `unconfirmed`, as the system. Reads already show them
 * as unconfirmed before this runs, so nobody answers one in that minute.
 */
export const BOOKING_TICK_CRON = "* * * * *";

/**
 * Bookings moved per statement, and statements per run: a backlog after an outage commits in
 * batches that stay well inside the statement timeout, and the next minute goes on.
 */
const BATCH_SIZE = 1000;
const MAX_BATCHES = 10;

export interface BookingTickDeps {
  db: Database;
  now?: () => Date;
  span?: JobSpanDeps;
  /** Tests only: a smaller batch. */
  batchSize?: number;
}

export interface BookingTickReport {
  unconfirmed: number;
}

export async function runBookingTick(deps: BookingTickDeps): Promise<BookingTickReport> {
  const now = deps.now?.() ?? new Date();
  const batchSize = deps.batchSize ?? BATCH_SIZE;
  // Demo bookings keep the state the demo gave them (spec 031b FR-010).
  const late = and(
    inArray(booking.status, movableFrom("unconfirmed", "system")),
    lte(booking.answerBy, now),
    eq(booking.demo, false),
  );
  let unconfirmed = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    // Each statement commits on the system handle: `booking_guard` stamps the system as the
    // actor and `booking_log` writes one event per booking. The outer condition is checked
    // again on each row, so an answer that commits first wins.
    const oldest = deps.db
      .select({ id: booking.id })
      .from(booking)
      .where(late)
      .orderBy(asc(booking.answerBy))
      .limit(batchSize);
    const moved = await deps.db
      .update(booking)
      .set({ status: "unconfirmed" })
      .where(and(inArray(booking.id, oldest), late))
      .returning({ id: booking.id });
    unconfirmed += moved.length;
    if (moved.length < batchSize) break;
  }
  return { unconfirmed };
}

/** The pg-boss handler: one span per run with counts only (constitution VIII). */
export function createBookingTickHandler(deps: BookingTickDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.bookingTick },
      async (span) => {
        const report = await runBookingTick(deps);
        span.set({ "job.outcome": "completed", "job.updated": report.unconfirmed });
      },
      deps.span,
    );
  };
}
