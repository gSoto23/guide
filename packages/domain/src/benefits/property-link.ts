import { zonedTimeToInstant } from "../guest/window.js";

/**
 * Which stay's code the property link shows (spec 028 Edge Cases, research R9): a stay counts from
 * 00:00 on its check-in day until its checkout time (the stay's, the property's, or 23:59). When
 * several count, the one that started first wins, so on a changeover day the departing stay shows
 * until it leaves. Extensions extend the code, not the stay, so they never keep a stay here.
 */
export interface PropertyLinkStay {
  id: string;
  checkInDate: string;
  checkoutDate: string;
  checkoutTime: string | null;
}

export interface PropertyLinkProperty {
  timeZone: string;
  checkoutTime: string | null;
}

export function stayForPropertyLink<T extends PropertyLinkStay>(
  stays: readonly T[],
  property: PropertyLinkProperty,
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
