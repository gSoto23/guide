"use client";

import { useTranslations } from "next-intl";
import { monthOf, monthTitle, monthTitles, shiftMonth, todayIn, type Month } from "@/lib/calendar";

/**
 * The calendar's month bar (spec 036a FR-007 to FR-009, the founder's decision of 2026-12-15):
 * plain chevron buttons around a slot as wide as the year's longest month title, so the arrows
 * never move; «Hoy» is a text link only off the current month, and keeps its place when hidden.
 * The slot stacks every title of the year in one grid cell, hidden but for the current one, so its
 * width follows the language and the font with no measuring.
 */
export function MonthBar({
  locale,
  month,
  onMonth,
}: {
  locale: string;
  month: Month;
  onMonth: (month: Month) => void;
}) {
  const t = useTranslations("calendar");
  const current = monthOf(todayIn());
  const isCurrent = current.year === month.year && current.month === month.month;
  return (
    <div className="month-bar">
      <button
        type="button"
        className="icon-button icon-previous"
        aria-label={t("previous")}
        onClick={() => onMonth(shiftMonth(month, -1))}
      />
      <div className="month-slot">
        {monthTitles(locale, month.year).map((title) => (
          <span key={title} className="month-slot-size" aria-hidden="true">
            {title}
          </span>
        ))}
        <h2 className="calendar-month" aria-live="polite">
          {monthTitle(locale, month)}
        </h2>
      </div>
      <button
        type="button"
        className="icon-button icon-next"
        aria-label={t("next")}
        onClick={() => onMonth(shiftMonth(month, 1))}
      />
      <button
        type="button"
        className={`button-link month-today${isCurrent ? " month-today-hidden" : ""}`}
        onClick={() => onMonth(current)}
      >
        {t("today")}
      </button>
    </div>
  );
}
