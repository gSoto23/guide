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
 * The format option that names a date's year when it isn't `year`, the current one where the guest
 * is (spec 045 FR-B01): «4 ene 2027» read in December 2026, «20 dic» then. No `year`, no year.
 */
export function yearShown(date: string, year?: string): { year?: "numeric" } {
  return year && !date.startsWith(year) ? { year: "numeric" } : {};
}

/**
 * This year in the house's time zone, for dates the server draws (follow-up after #157): from
 * 18:00 on 31 December in Costa Rica, UTC is already in the next year. Costa Rica when the house
 * has no zone or the zone is unknown, as the Benefits network and the houses' default.
 */
export function yearIn(timeZone: string | null | undefined, now: Date = new Date()): string {
  const year = (zone: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric" }).format(now);
  try {
    return year(timeZone || "America/Costa_Rica");
  } catch {
    return year("America/Costa_Rica");
  }
}

/**
 * One of a stay's days for the guest (spec 040, item 17): «15 dic» in the Check-in row and
 * «Martes 15 de diciembre» in its sheet, with the year when it isn't `year` (spec 045). The date
 * is a calendar day in the house, so it is formatted in UTC and never moves with the phone's time
 * zone.
 */
export function stayDay(date: string, lang: string, form: "short" | "long", year?: string): string {
  const [y, month, day] = date.split("-").map(Number);
  const instant = new Date(Date.UTC(y!, month! - 1, day!));
  const shown = yearShown(date, year);
  if (form === "short") {
    return new Intl.DateTimeFormat(lang, {
      day: "numeric",
      month: "short",
      ...shown,
      timeZone: "UTC",
    })
      .format(instant)
      .replace(/\.$/, "");
  }
  const text = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...shown,
    timeZone: "UTC",
  }).format(instant);
  // «martes, 15 de diciembre» reads as «Martes 15 de diciembre» in the drawing.
  const plain = lang.startsWith("es") ? text.replace(/^(\p{L}+), /u, "$1 ") : text;
  return plain.charAt(0).toLocaleUpperCase(lang) + plain.slice(1);
}

/**
 * The Check-in row's two ends, «15 dic, 15:00» and «4 ene 2027, 10:00». Each end keeps its words
 * together, so a narrow row breaks at the arrow and never inside a date (spec 045 FR-B03).
 */
export function stayEnds(
  stay: StayDays,
  lang: string,
  year?: string,
): { checkIn: string; checkout: string } {
  const at = (date: string, time: string | null) =>
    `${stayDay(date, lang, "short", year)}${time ? `, ${time}` : ""}`.replace(/\s/g, "\u00a0");
  return {
    checkIn: at(stay.checkInDate, stay.checkInTime),
    checkout: at(stay.checkoutDate, stay.checkoutTime),
  };
}
