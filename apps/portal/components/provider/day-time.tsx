"use client";

import { useTranslations } from "next-intl";
import { addDays, todayIn } from "@guidesk/domain";
import { formatShortDay, formatTime } from "@/lib/provider/format";
import { useProvider } from "./provider-context";

/** «Hoy, 2:31 p. m.», «Ayer, 5:05 p. m.» or «19 dic, 9:00 a. m.», in the business's time zone. */
export function dayTimeText(
  t: (key: "today" | "yesterday" | "on", values: Record<string, string>) => string,
  locale: string,
  iso: string,
  timeZone: string,
  now: Date = new Date(),
): string {
  const time = formatTime(locale, iso, timeZone);
  const day = todayIn(timeZone, new Date(iso));
  const today = todayIn(timeZone, now);
  if (day === today) return t("today", { time });
  if (day === addDays(today, -1)) return t("yesterday", { time });
  return t("on", { day: formatShortDay(locale, day), time });
}

/** When something happened, said by day as the business lives it. */
export function DayTime({ iso }: { iso: string }) {
  const t = useTranslations("provider.when");
  const { locale, business } = useProvider();
  return <>{dayTimeText(t, locale, iso, business.timeZone)}</>;
}
