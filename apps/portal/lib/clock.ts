import { wholeTimes } from "@guidesk/domain/time-text";

/**
 * Every time of day the portal shows, for the host, the business and the admin (spec 039 FR-105):
 * 24-hour in Spanish, «07:00» and «13:41», as the drawings, the house data and the guide write
 * it; "7:00 AM" in English. The one place that sets how an hour is written: a test keeps the rest
 * of the portal from setting its own.
 */
export function clockOptions(locale: string): Intl.DateTimeFormatOptions {
  return locale === "en"
    ? { hour: "numeric", minute: "2-digit", hour12: true }
    : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
}

/** `dateStyle: "medium"`'s parts, «30 nov 2026», which Intl won't mix with the clock's options. */
export const MEDIUM_DAY: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

/**
 * A date with its time: `date` holds the day's parts (day, month, year, weekday) and the clock comes
 * from `clockOptions`. `tag` is the Intl locale the caller already uses for its days.
 */
export function formatDayAndClock(
  tag: string,
  locale: string,
  moment: Date | string,
  date: Intl.DateTimeFormatOptions,
  timeZone?: string,
): string {
  return wholeTimes(
    new Intl.DateTimeFormat(tag, {
      ...date,
      ...clockOptions(locale),
      ...(timeZone ? { timeZone } : {}),
    }).format(typeof moment === "string" ? new Date(moment) : moment),
  );
}

/** A moment's time of day, «13:41» or "1:41 PM", in `timeZone` or the reader's own. */
export function formatClockAt(locale: string, moment: Date | string, timeZone?: string): string {
  return formatDayAndClock(locale === "en" ? "en-US" : "es", locale, moment, {}, timeZone);
}

/** A stored clock time `HH:MM`, such as a booking's, as «19:00» or "7:00 PM". */
export function formatClockText(locale: string, clock: string): string {
  const [hour, minute] = clock.split(":").map(Number);
  return formatClockAt(locale, new Date(Date.UTC(1970, 0, 1, hour ?? 0, minute ?? 0)), "UTC");
}
