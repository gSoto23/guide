import { useTranslations } from "next-intl";
import { busiestDay, CHART, chartGeometry, type DayOpens, type Formatters } from "@/lib/analytics";
import { formatLongDay, formatShortDay } from "@/lib/provider/format";

/**
 * «Aperturas de la guía por día» (spec 032c FR-003, research R5): an inline SVG line with a point
 * per day and five dates under it, the total and the busiest day as text, and the same numbers in
 * a table for assistive technology. The drawing is hidden from it, since the table says it all.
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
  const busiest = busiestDay(days);
  if (!busiest) return <p className="muted">{t("empty.opens")}</p>;
  const total = days.reduce((sum, entry) => sum + entry.opens, 0);
  const { points, ticks } = chartGeometry(days);
  const baseline = CHART.height - CHART.bottom;
  return (
    <figure className="line-chart">
      <svg
        className="line-chart-drawing"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        aria-hidden="true"
        focusable="false"
      >
        <line
          className="line-chart-base"
          x1={CHART.side}
          x2={CHART.width - CHART.side}
          y1={baseline}
          y2={baseline}
        />
        <polyline
          className="line-chart-line"
          points={points.map((point) => `${point.x},${point.y}`).join(" ")}
        />
        {points.map((point, index) => (
          <circle
            key={days[index]!.day}
            className="line-chart-point"
            cx={point.x}
            cy={point.y}
            r={4}
          />
        ))}
      </svg>
      <div className="line-chart-ticks" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick.day} style={{ left: `${tick.at * 100}%` }}>
            {formatShortDay(locale, tick.day)}
          </span>
        ))}
      </div>
      <figcaption>
        {t("chart.summary", {
          total,
          day: formatLongDay(locale, busiest.day),
          opens: format.number(busiest.opens),
        })}
      </figcaption>
      <table className="visually-hidden">
        <caption>{t("chart.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("chart.day")}</th>
            <th scope="col">{t("chart.opens")}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((entry) => (
            <tr key={entry.day}>
              <th scope="row">{formatLongDay(locale, entry.day)}</th>
              <td>{format.number(entry.opens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
