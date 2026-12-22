import { zonedTimeToInstant } from "../guest/window.js";

/**
 * The house's stay of today, for the host's «Hoy» card (spec 028 Edge Cases, research R9): a stay
 * counts from 00:00 on its check-in day until its checkout time (the stay's, the property's, or
 * 23:59). When several count, the one that started first wins, so on a changeover day the departing
 * stay shows until it leaves. Extensions extend the code, not the stay, so they never keep a stay
 * here. Since spec 040 (FR-H09) no guest route uses it: a guest sees only their own stay's code.
 */
export interface TodaysStay {
  id: string;
  checkInDate: string;
  checkoutDate: string;
  checkoutTime: string | null;
}

export interface TodaysStayProperty {
  timeZone: string;
  checkoutTime: string | null;
}

export function todaysStay<T extends TodaysStay>(
  stays: readonly T[],
  property: TodaysStayProperty,
  now: Date,
): T | null {
  const time = now.getTime();
  const current = stays.filter((stay) => {
    const opens = zonedTimeToInstant(stay.checkInDate, "00:00", property.timeZone).getTime();
    const checkoutTime = (stay.checkoutTime ?? property.checkoutTime ?? "23:59").slice(0, 5);
    const leaves = zonedTimeToInstant(stay.checkoutDate, checkoutTime, property.timeZone).getTime();
    return opens <= time && time < leaves;
  });
  current.sort(
    (a, b) =>
      a.checkInDate.localeCompare(b.checkInDate) ||
      a.checkoutDate.localeCompare(b.checkoutDate) ||
      a.id.localeCompare(b.id),
  );
  return current[0] ?? null;
}
