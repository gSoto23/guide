import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { busiestDay, CHART, chartGeometry, type DayOpens, type Formatters } from "@/lib/analytics";
import { costaRicaToday } from "@/lib/money";
import { formatLongDay, formatShortDay } from "@/lib/provider/format";

/**
 * «Aperturas de la guía por día» (spec 032c FR-003, research R5; spec 035 FR-027, R9): an inline
 * SVG line with a point per day, the y axis 0, half and top with gridlines, five dates under it,
 * today's still-counting segment dashed, the total and the busiest day as text, and the same
 * numbers in a table that «Ver como tabla» shows. The drawing is hidden from assistive technology,
 * since the table says it all.
 */
export function DailyLineChart({
  locale,
  days,
  format,
}: {
  locale: string;
  days: DayOpens[];
  format: Formatters;
}) {
  const t = useTranslations("analytics");
  const tableId = useId();
  const [showTable, setShowTable] = useState(false);
  const busiest = busiestDay(days);
  if (!busiest) return <p className="muted">{t("empty.opens")}</p>;
  const total = days.reduce((sum, entry) => sum + entry.opens, 0);
  const { points, ticks, yTicks, partial } = chartGeometry(days, costaRicaToday());
  const solid = partial ? points.slice(0, -1) : points;
  const last = points.at(-1)!;
  const beforeLast = points.at(-2);
  const lastDay = days.at(-1)!.day;
  return (
    <figure className="line-chart">
      <div className="line-chart-plot">
        <div className="line-chart-y" aria-hidden="true">
          {yTicks.map((tick) => (
            <span key={tick.value} style={{ top: `${tick.at * 100}%` }}>
              {format.number(tick.value)}
            </span>
          ))}
        </div>
        <svg
          className="line-chart-drawing"
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          aria-hidden="true"
          focusable="false"
        >
          {yTicks.map((tick) => (
            <line
              key={tick.value}
              className={tick.value === 0 ? "line-chart-base" : "line-chart-grid"}
              x1={CHART.side}
              x2={CHART.width - CHART.side}
              y1={tick.y}
              y2={tick.y}
            />
          ))}
          <polyline
            className="line-chart-line"
            points={solid.map((point) => `${point.x},${point.y}`).join(" ")}
          />
          {partial && beforeLast ? (
            <line
              className="line-chart-line line-chart-partial"
              x1={beforeLast.x}
              y1={beforeLast.y}
              x2={last.x}
              y2={last.y}
            />
          ) : null}
          {points.map((point, index) => (
            <g key={days[index]!.day}>
              <circle className="line-chart-point" cx={point.x} cy={point.y} r={4} />
              <circle className="line-chart-hit" cx={point.x} cy={point.y} r={10}>
                <title>
                  {t("chart.point", {
                    day: formatShortDay(locale, days[index]!.day),
                    count: days[index]!.opens,
                  })}
                </title>
              </circle>
            </g>
          ))}
        </svg>
        <div className="line-chart-ticks" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick.day} style={{ left: `${tick.at * 100}%` }}>
              {partial && tick.day === lastDay
                ? t("chart.today")
                : formatShortDay(locale, tick.day)}
            </span>
          ))}
        </div>
      </div>
      <figcaption>
        {t("chart.summary", {
          total,
          day: formatLongDay(locale, busiest.day),
          opens: format.number(busiest.opens),
        })}{" "}
        <button
          type="button"
          className="button-link"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => setShowTable((shown) => !shown)}
        >
          {showTable ? t("chart.hideTable") : t("chart.showTable")}
        </button>
      </figcaption>
      <table id={tableId} className={showTable ? "data-table" : "visually-hidden"}>
        <caption className={showTable ? "visually-hidden" : undefined}>
          {t("chart.caption")}
        </caption>
        <thead>
          <tr>
            <th scope="col">{t("chart.day")}</th>
            <th scope="col" className="num">
              {t("chart.opens")}
            </th>
          </tr>
        </thead>
        <tbody>
          {days.map((entry) => (
            <tr key={entry.day}>
              <th scope="row">{formatLongDay(locale, entry.day)}</th>
              <td className="num">{format.number(entry.opens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
