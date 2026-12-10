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
