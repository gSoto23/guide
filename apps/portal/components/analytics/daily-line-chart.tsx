import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { busiestDay, chartGeometry, type DayOpens, type Formatters } from "@/lib/analytics";
import { shortWeekday } from "@/lib/home";
import { costaRicaToday } from "@/lib/money";
import { formatLongDay, formatShortDay } from "@/lib/provider/format";

/**
 * «Aperturas por día» (spec 032c FR-003; redrawn in spec 038 FR-030): the line over a soft fill,
 * today's still-counting stretch dashed, and one day with its number: the busiest, or the one
 * under the pointer or chosen with the arrow keys. «Ver como tabla» shows the same numbers, which
 * assistive technology always has.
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
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const [showTable, setShowTable] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const busiest = busiestDay(days);
  if (!busiest) {
    return (
      <>
        <h2 id={`${id}-title`}>{t("sections.opens")}</h2>
        <p className="muted">{t("empty.opens")}</p>
      </>
    );
  }
  const { points, ticks, yTicks, partial } = chartGeometry(days, costaRicaToday());
  const solid = partial ? points.slice(0, -1) : points;
  const line = solid.map((point) => `${point.x},${point.y}`).join(" ");
  const widest = Math.max(...yTicks.map((tick) => format.number(tick.value).length));
  const last = days.length - 1;
  const shown = chosen ?? days.indexOf(busiest);
  const at = points[shown]!;
  const side = at.x < 12 ? "start" : at.x > 88 ? "end" : "middle";

  function follow(event: PointerEvent<HTMLDivElement>) {
    const box = plot.current?.getBoundingClientRect();
    if (!box?.width) return;
    const share = (event.clientX - box.left) / box.width;
    setChosen(Math.min(last, Math.max(0, Math.round(share * last))));
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const next = {
      ArrowLeft: shown - 1,
      ArrowDown: shown - 1,
      ArrowRight: shown + 1,
      ArrowUp: shown + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setChosen(Math.min(last, Math.max(0, next)));
  }

  return (
    <>
      <div className="screen-card-head">
        <h2 id={`${id}-title`}>{t("sections.opens")}</h2>
        <button
          type="button"
          className="button-link"
          aria-expanded={showTable}
          aria-controls={`${id}-table`}
          onClick={() => setShowTable((open) => !open)}
        >
          {showTable ? t("chart.hideTable") : t("chart.showTable")}
        </button>
      </div>
      <div className="line-chart">
        <div className="line-chart-y" style={{ minWidth: `${widest}ch` }} aria-hidden="true">
          {yTicks.map((tick) => (
            <span key={tick.value} style={{ top: `${tick.y}%` }}>
              {format.number(tick.value)}
            </span>
          ))}
        </div>
        <div
          ref={plot}
          className="line-chart-plot"
          role="slider"
          tabIndex={0}
          aria-label={t("chart.pick")}
          aria-valuemin={1}
          aria-valuemax={days.length}
          aria-valuenow={shown + 1}
          aria-valuetext={t("chart.point", {
            day: formatLongDay(locale, days[shown]!.day),
            count: days[shown]!.opens,
          })}
          onPointerDown={follow}
          onPointerMove={follow}
          onPointerLeave={() => setChosen(null)}
          onBlur={() => setChosen(null)}
          onKeyDown={move}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {yTicks.map((tick) => (
              <line
                key={tick.value}
                className="line-chart-grid"
                x1={0}
                x2={100}
                y1={tick.y}
                y2={tick.y}
              />
            ))}
            <polygon
              className="line-chart-fill"
              points={`${solid[0]!.x},100 ${line} ${solid.at(-1)!.x},100`}
            />
            <polyline className="line-chart-line" points={line} />
            {partial ? (
              <line
                className="line-chart-line line-chart-partial"
                x1={solid.at(-1)!.x}
                y1={solid.at(-1)!.y}
                x2={points[last]!.x}
                y2={points[last]!.y}
              />
            ) : null}
          </svg>
          <span
            className="line-chart-dot"
            style={{ left: `${at.x}%`, top: `${at.y}%` }}
            aria-hidden="true"
          />
          <span
            className={`line-chart-label line-chart-label-${side}`}
            style={{ left: `${at.x}%`, top: `${at.y}%` }}
            aria-hidden="true"
          >
            {format.number(days[shown]!.opens)} · {shortWeekday(locale, days[shown]!.day)}
          </span>
        </div>
        <div className="line-chart-ticks" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick.day} style={{ left: `${tick.x}%` }}>
              {partial && tick.day === days[last]!.day
                ? t("chart.today")
                : formatShortDay(locale, tick.day)}
            </span>
          ))}
        </div>
      </div>
      <table id={`${id}-table`} className={showTable ? "data-table" : "visually-hidden"}>
        <caption className="visually-hidden">{t("sections.opens")}</caption>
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
    </>
  );
}
