/**
 * A formatted text whose times stay on one line: «6:54 p. m.» and "6:54 PM" get non-breaking
 * spaces, whatever the runtime puts there (spec 038). Its own module, for the guide's small script.
 */
export function wholeTimes(text: string): string {
  return text.replace(/\d\s[ap](?:\.\s?m\.|m\b)/gi, (time) => time.replace(/\s/g, " "));
}

/** A stay's days and its own times, as the guest's session gives them (`yyyy-mm-dd`, `HH:MM`). */
export interface StayDays {
  checkInDate: string;
  checkInTime: string | null;
  checkoutDate: string;
  checkoutTime: string | null;
}

/**
 * One of a stay's days for the guest (spec 040, item 17): «15 dic» in the Check-in row and
 * «Martes 15 de diciembre» in its sheet. The date is a calendar day in the house, so it is
 * formatted in UTC and never moves with the phone's time zone.
 */
export function stayDay(date: string, lang: string, form: "short" | "long"): string {
  const [year, month, day] = date.split("-").map(Number);
  const instant = new Date(Date.UTC(year!, month! - 1, day!));
  if (form === "short") {
    return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", timeZone: "UTC" })
      .format(instant)
      .replace(/\.$/, "");
  }
  const text = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(instant);
  // «martes, 15 de diciembre» reads as «Martes 15 de diciembre» in the drawing.
  const plain = lang.startsWith("es") ? text.replace(/^(\p{L}+), /u, "$1 ") : text;
  return plain.charAt(0).toLocaleUpperCase(lang) + plain.slice(1);
}

/** The Check-in row's two ends, «15 dic, 15:00» and «25 dic, 10:00». */
export function stayEnds(stay: StayDays, lang: string): { checkIn: string; checkout: string } {
  const at = (date: string, time: string | null) =>
    wholeTimes(`${stayDay(date, lang, "short")}${time ? `, ${time}` : ""}`);
  return {
    checkIn: at(stay.checkInDate, stay.checkInTime),
    checkout: at(stay.checkoutDate, stay.checkoutTime),
  };
}
