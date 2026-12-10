import { and, eq, gt, isNull, lte, or, type SQL } from "drizzle-orm";
import type { ProviderBookingListView } from "@guidesk/contracts";
import { booking } from "@guidesk/db";

/** «Pasadas sin compra» reaches back this many days (data model, panel lists). */
const PAST_DAYS = 30;

/**
 * The three panel lists of spec 030 (data model, P6), as conditions on `booking` at `now`:
 * «Por responder» (its count is the tab's), «Próximas» and «Pasadas sin compra».
 */
export function bookingListConditions(now: Date): Record<ProviderBookingListView, SQL> {
  const pastFrom = new Date(now.getTime() - PAST_DAYS * 24 * 60 * 60 * 1000);
  return {
    answer: and(eq(booking.status, "pending"), gt(booking.answerBy, now)) as SQL,
    upcoming: or(
      and(eq(booking.status, "confirmed"), gt(booking.overAt, now)),
      and(eq(booking.status, "proposed"), gt(booking.answerBy, now)),
    ) as SQL,
    past: and(
      eq(booking.status, "confirmed"),
      lte(booking.overAt, now),
      gt(booking.overAt, pastFrom),
      isNull(booking.purchaseId),
    ) as SQL,
  };
}
