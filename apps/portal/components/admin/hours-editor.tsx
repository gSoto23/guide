"use client";

import { useTranslations } from "next-intl";
import {
  hoursProblems,
  MAX_RANGES_PER_DAY,
  WEEKDAYS,
  type BusinessHours,
  type Weekday,
} from "@guidesk/domain";
import { closesNextDay, withRange } from "@/lib/admin/businesses";

/**
 * A business's opening hours (spec 027 US2, research R9): each day closed or with one or two
 * ranges; a range that closes at or before it opens runs past midnight and says so. Problems show
 * by their day as they are typed.
 */
export function HoursEditor({
  value,
  onChange,
  serverErrors,
  disabled,
}: {
  value: BusinessHours;
  onChange: (next: BusinessHours) => void;
  /** Field errors from the API (`hours.mon`…). */
  serverErrors?: Record<string, readonly string[]>;
  disabled?: boolean;
}) {
  const t = useTranslations("admin.businesses.hours");
  const problems = hoursProblems(value);
  const setDay = (day: Weekday, ranges: BusinessHours[Weekday]) =>
    onChange({ ...value, [day]: ranges });

  return (
    <fieldset className="hours-editor" disabled={disabled}>
      <legend>{t("legend")}</legend>
      <p className="muted">{t("help")}</p>
      {WEEKDAYS.map((day) => {
        const ranges = value[day];
        const problem = problems[day] ?? serverErrors?.[`hours.${day}`]?.[0];
        const errorId = `hours-${day}-error`;
        return (
          <div
            key={day}
            className="hours-day"
            role="group"
            aria-labelledby={`hours-${day}-name`}
            aria-describedby={problem ? errorId : undefined}
          >
            <p className="hours-day-name" id={`hours-${day}-name`}>
              {t(`days.${day}`)}
            </p>
            <div className="hours-day-ranges">
              {ranges.length === 0 ? <p className="muted">{t("closed")}</p> : null}
              {ranges.map((range, index) => (
                <div className="hours-range" key={index}>
                  <label>
                    <span className="visually-hidden">
                      {t("opensLabel", { day: t(`days.${day}`), number: index + 1 })}
                    </span>
                    <input
                      type="time"
                      required
                      value={range.open}
                      aria-invalid={Boolean(problem)}
                      onChange={(event) =>
                        setDay(
                          day,
                          ranges.map((item, at) =>
                            at === index ? { ...item, open: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <span aria-hidden="true">–</span>
                  <label>
                    <span className="visually-hidden">
                      {t("closesLabel", { day: t(`days.${day}`), number: index + 1 })}
                    </span>
                    <input
                      type="time"
                      required
                      value={range.close}
                      aria-invalid={Boolean(problem)}
                      onChange={(event) =>
                        setDay(
                          day,
                          ranges.map((item, at) =>
                            at === index ? { ...item, close: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  {closesNextDay(range) ? <span className="muted">{t("nextDay")}</span> : null}
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() =>
                      setDay(
                        day,
                        ranges.filter((_, at) => at !== index),
                      )
                    }
                  >
                    {t("remove")}
                    <span className="visually-hidden">
                      {" "}
                      {t("rangeName", { day: t(`days.${day}`), number: index + 1 })}
                    </span>
                  </button>
                </div>
              ))}
              {ranges.length < MAX_RANGES_PER_DAY ? (
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => setDay(day, withRange(ranges))}
                >
                  {ranges.length === 0 ? t("addFirst") : t("addSecond")}
                  <span className="visually-hidden"> {t(`days.${day}`)}</span>
                </button>
              ) : null}
            </div>
            {problem ? (
              <p className="field-error" id={errorId}>
                {t(`problems.${problem}`)}
              </p>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
