import { addDays } from "../benefits/validity.js";
import { zonedTimeToInstant } from "../guest/window.js";
import { WEEKDAYS, type BusinessHours, type Weekday } from "../network/index.js";
import { todayIn } from "../properties/stays.js";
import { BOOKING_LEAD_MINUTES, BOOKING_STEP_MINUTES } from "./limits.js";

/**
 * Booking days and times (spec 030 FR-005, research D4 and D5), in the business's time zone. A
 * range that closes at or before it opens runs past midnight and belongs to the day it opens: its
 * late times carry that date and the next day's clock time.
 */
export interface BookingWindow {
  /** The code's first and last valid days, `YYYY-MM-DD`. */
  firstDay: string;
  lastDay: string;
}

export interface BookingDeadlines {
  /** The business answers before this: the booking time, or the day's first opening. */
  answerBy: Date;
  /** The booking is over after this: the booking time, or the day's last closing. */
  overAt: Date;
}

const DAY_MINUTES = 24 * 60;

const minutesOf = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number);
  return (hours as number) * 60 + (minutes as number);
};

const clock = (minutes: number) => {
  const inDay = minutes % DAY_MINUTES;
  const hh = String(Math.floor(inDay / 60)).padStart(2, "0");
  const mm = String(inDay % 60).padStart(2, "0");
  return `${hh}:${mm}`;
};

function weekdayOf(date: string): Weekday {
  const [year, month, day] = date.split("-").map(Number);
  const sundayFirst = new Date(
    Date.UTC(year as number, (month as number) - 1, day as number),
  ).getUTCDay();
  return WEEKDAYS[(sundayFirst + 6) % 7] as Weekday;
}

/** The day's ranges as minutes from its 00:00; a range past midnight closes after 24:00. */
function rangesOf(hours: BusinessHours, date: string): { open: number; close: number }[] {
  return hours[weekdayOf(date)].map((range) => {
    const open = minutesOf(range.open);
    const close = minutesOf(range.close);
    return { open, close: close <= open ? close + DAY_MINUTES : close };
  });
}

/** The instant of a minute counted from the date's 00:00 (it may fall on the next day). */
function instantOf(date: string, minutes: number, timeZone: string): Date {
  const day = minutes >= DAY_MINUTES ? addDays(date, 1) : date;
  return zonedTimeToInstant(day, clock(minutes), timeZone);
}

/**
 * Every 15-minute step within the day's ranges, as minutes from its 00:00, in order. A range past
 * midnight may repeat the day's own early times (00:00–03:00 with 21:00–01:00, valid hours since
 * they don't overlap in time); the day's own time is kept, so each `HH:MM` names one instant and
 * `bookingDeadlines` agrees with the list the guest picked from.
 */
function slotMinutes(hours: BusinessHours, date: string): number[] {
  const byClock = new Map<number, number>();
  for (const { open, close } of rangesOf(hours, date)) {
    const first = Math.ceil(open / BOOKING_STEP_MINUTES) * BOOKING_STEP_MINUTES;
    for (let minute = first; minute < close; minute += BOOKING_STEP_MINUTES) {
      const known = byClock.get(minute % DAY_MINUTES);
      if (known === undefined || minute < known) byClock.set(minute % DAY_MINUTES, minute);
    }
  }
  return [...byClock.values()].sort((a, b) => a - b);
}

function windowEnd(window: BookingWindow, timeZone: string): Date {
  return zonedTimeToInstant(addDays(window.lastDay, 1), "00:00", timeZone);
}

/**
 * The times a guest may pick on a date, `HH:MM`, in order: at least 30 minutes from now, and before
 * the code ends. Empty for a date outside the window or without hours.
 */
export function bookingTimes(
  hours: BusinessHours,
  date: string,
  window: BookingWindow,
  now: Date,
  timeZone: string,
): string[] {
  if (date < window.firstDay || date > window.lastDay) return [];
  const earliest = now.getTime() + BOOKING_LEAD_MINUTES * 60_000;
  const end = windowEnd(window, timeZone).getTime();
  return slotMinutes(hours, date)
    .filter((minute) => {
      const at = instantOf(date, minute, timeZone).getTime();
      return at >= earliest && at < end;
    })
    .map(clock);
}

/**
 * When a booking needs an answer and when it is over (D5), or null when the date has no hours or
 * the time is not one of its steps. Computed once at insert, so later hour changes don't move it.
 */
export function bookingDeadlines(
  hours: BusinessHours,
  date: string,
  time: string | null,
  timeZone: string,
): BookingDeadlines | null {
  if (time !== null) {
    const wanted = minutesOf(time);
    const minute = slotMinutes(hours, date).find((slot) => slot % DAY_MINUTES === wanted);
    if (minute === undefined) return null;
    const at = instantOf(date, minute, timeZone);
    return { answerBy: at, overAt: at };
  }
  const ranges = rangesOf(hours, date);
  if (ranges.length === 0) return null;
  const open = Math.min(...ranges.map((range) => range.open));
  const close = Math.max(...ranges.map((range) => range.close));
  return { answerBy: instantOf(date, open, timeZone), overAt: instantOf(date, close, timeZone) };
}

/**
 * The dates a guest may pick, from today to the code's last day: with a time, the days that still
 * have a time; without one, the days whose first opening is at least 30 minutes away, so every
 * booking leaves the business time to answer.
 */
export function bookingDays(
  hours: BusinessHours,
  window: BookingWindow,
  asksTime: boolean,
  now: Date,
  timeZone: string,
): string[] {
  const today = todayIn(timeZone, now);
  const earliest = now.getTime() + BOOKING_LEAD_MINUTES * 60_000;
  const days: string[] = [];
  for (
    let date = today > window.firstDay ? today : window.firstDay;
    date <= window.lastDay;
    date = addDays(date, 1)
  ) {
    const open = asksTime
      ? bookingTimes(hours, date, window, now, timeZone).length > 0
      : (bookingDeadlines(hours, date, null, timeZone)?.answerBy.getTime() ?? 0) >= earliest;
    if (open) days.push(date);
  }
  return days;
}
