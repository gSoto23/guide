import { WEEKDAYS, type BusinessHours, type HoursRange, type Weekday } from "../network/index.js";

/**
 * «Abierto ahora» (spec 028 FR-014, research R11), from a business's weekly hours (spec 027) and
 * the property's time zone. A range that closes at or before it opens runs past midnight into the
 * next day. Null when no hours are set.
 */
const minutesOf = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number);
  return (hours as number) * 60 + (minutes as number);
};

function localClock(now: Date, timeZone: string): { day: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const day = get("weekday").toLowerCase().slice(0, 3) as Weekday;
  return { day, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

const crossesMidnight = (range: HoursRange) => minutesOf(range.close) <= minutesOf(range.open);

export function isOpenNow(
  hours: BusinessHours | null,
  timeZone: string,
  now: Date,
): boolean | null {
  if (!hours || WEEKDAYS.every((day) => hours[day].length === 0)) return null;
  const { day, minutes } = localClock(now, timeZone);
  const today = hours[day];
  const yesterday = hours[WEEKDAYS[(WEEKDAYS.indexOf(day) + 6) % 7] as Weekday];
  const openToday = today.some((range) => {
    const open = minutesOf(range.open);
    return crossesMidnight(range)
      ? minutes >= open
      : minutes >= open && minutes < minutesOf(range.close);
  });
  const spillover = yesterday.some(
    (range) => crossesMidnight(range) && minutes < minutesOf(range.close),
  );
  return openToday || spillover;
}

/** Days in a row with the same ranges, or closed (spec 036b FR-017, data-model). */
export interface HoursGroup {
  days: Weekday[];
  ranges: HoursRange[] | "closed";
}

/** When the business next opens or closes, from the house's clock. */
export interface HoursNext {
  kind: "opens" | "closes";
  day: "today" | "tomorrow" | Weekday;
  time: string;
}

export interface HoursSummary {
  groups: HoursGroup[];
  next: HoursNext | null;
}

const sameRanges = (a: HoursRange[], b: HoursRange[]) =>
  a.length === b.length &&
  a.every((range, index) => range.open === b[index]?.open && range.close === b[index]?.close);

const sortedRanges = (hours: BusinessHours, day: Weekday) =>
  [...hours[day]].sort((a, b) => minutesOf(a.open) - minutesOf(b.open));

/** The week with matching days in a row grouped: G5's hours and A2's one line (V1 FD 35). */
export function groupHours(hours: BusinessHours): HoursGroup[] {
  const groups: HoursGroup[] = [];
  for (const day of WEEKDAYS) {
    const ranges = sortedRanges(hours, day);
    const last = groups.at(-1);
    const lastRanges = last?.ranges;
    const matches =
      lastRanges !== undefined &&
      (lastRanges === "closed" ? ranges.length === 0 : sameRanges(lastRanges, ranges));
    if (last && matches) last.days.push(day);
    else groups.push({ days: [day], ranges: ranges.length === 0 ? "closed" : ranges });
  }
  return groups;
}

/**
 * A business's week as G5 shows it (spec 036b FR-017): matching days in a row grouped (Lun–Vie
 * 08:00–17:00 · Sáb 09:00–13:00 · Dom cerrado), and when it next opens or closes, in the house's
 * time zone. A range that closes at or before it opens runs past midnight. Null without hours.
 */
export function summarizeHours(
  hours: BusinessHours | null,
  timeZone: string,
  now: Date,
): HoursSummary | null {
  if (!hours || WEEKDAYS.every((day) => hours[day].length === 0)) return null;
  return { groups: groupHours(hours), next: nextChange(hours, timeZone, now) };
}

function nextChange(hours: BusinessHours, timeZone: string, now: Date): HoursNext | null {
  const { day, minutes } = localClock(now, timeZone);
  const index = WEEKDAYS.indexOf(day);
  const dayAt = (offset: number) => WEEKDAYS[(index + offset + 7) % 7] as Weekday;
  const when = (offset: number): HoursNext["day"] =>
    offset === 0 ? "today" : offset === 1 ? "tomorrow" : dayAt(offset);
  // Open now from yesterday's range past midnight: it closes today.
  const spill = hours[dayAt(-1)].find(
    (range) => crossesMidnight(range) && minutes < minutesOf(range.close),
  );
  if (spill) return { kind: "closes", day: "today", time: spill.close };
  for (const range of sortedRanges(hours, day)) {
    const open = minutesOf(range.open);
    if (minutes < open) return { kind: "opens", day: "today", time: range.open };
    if (crossesMidnight(range)) return { kind: "closes", day: "tomorrow", time: range.close };
    if (minutes < minutesOf(range.close)) {
      return { kind: "closes", day: "today", time: range.close };
    }
  }
  for (let offset = 1; offset <= 7; offset += 1) {
    const first = sortedRanges(hours, dayAt(offset))[0];
    if (first) return { kind: "opens", day: when(offset), time: first.open };
  }
  return null;
}
