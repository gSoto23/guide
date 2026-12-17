import Link from "next/link";
import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import type { HomeStay, HomeSummary } from "@guidesk/contracts";
import { startWithCapital, stripBars, stripDays, weekdayAndDay } from "@/lib/home";
import { formatShortDay } from "@/lib/provider/format";

/** Guest, guests and channel as one line; a booking with no name says only its channel. */
function stayLine(t: ReturnType<typeof useTranslations<"home">>, stay: HomeStay): string {
  return [
    stay.guestName,
    stay.guests === null ? null : t("movements.guests", { count: stay.guests }),
    stay.channel,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * «Llegadas y salidas» (spec 038 FR-016): today and tomorrow, each house on its own date, with the
 * guest's first name, and then the next day with arrivals in one line.
 */
export function HomeMovements({
  locale,
  summary,
}: {
  locale: string;
  summary: Pick<HomeSummary, "date" | "movements" | "nextDay">;
}) {
  const t = useTranslations("home");
  const calendar = useTranslations("calendar");
  const days = (["today", "tomorrow"] as const)
    .map((day) => ({ day, items: summary.movements.filter((item) => item.day === day) }))
    .filter((group) => group.items.length > 0);
  const { nextDay } = summary;
  return (
    <section className="card screen-card" aria-labelledby="home-movements">
      <div className="screen-card-head">
        <h2 id="home-movements">{t("movements.title")}</h2>
        <Link href={`/${locale}/calendar`}>{t("movements.calendar")}</Link>
      </div>
      {days.length === 0 ? <p className="muted">{t("movements.empty")}</p> : null}
      {days.map((group) => (
        <div key={group.day}>
          <h3 className="home-day">
            {t(`movements.${group.day}`)},{" "}
            {weekdayAndDay(locale, group.items[0]!.date, summary.date)}
          </h3>
          <ul className="home-rows">
            {group.items.map((item) => (
              <li key={`${item.kind}-${item.stayId}`}>
                <Link className="home-move" href={`/${locale}/calendar/stays/${item.stayId}`}>
                  <span
                    className={`badge ${item.kind === "arrives" ? "badge-success" : "badge-neutral"}`}
                  >
                    {t(`movements.${item.kind}`)}
                  </span>
                  <span className="home-task-text">
                    <span className="home-task-title">{item.propertyName}</span>
                    <span className="home-task-detail">
                      {stayLine(t, item)}
                      {item.mayBeBlock ? ` · ${calendar("mayBeBlock")}` : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {nextDay ? (
        <div className="home-next">
          <h3 className="home-day">
            {startWithCapital(weekdayAndDay(locale, nextDay.date, summary.date))}
          </h3>
          <p>
            {nextDay.everyHouse
              ? t("movements.nextEvery", { count: nextDay.stays })
              : nextDay.propertyName
                ? t("movements.nextOne", { count: nextDay.stays, house: nextDay.propertyName })
                : t("movements.nextSome", { count: nextDay.stays, houses: nextDay.houses })}
          </p>
        </div>
      ) : null}
    </section>
  );
}

/**
 * «Próximos 14 días» (spec 038 FR-017), only from 1024 px: a row per house with its stays as
 * links, as in Calendario: each booking once, no cancelled stay, and a possible block dashed and
 * marked. A screen reader gets a list per house, with the dates each bar draws.
 */
export function HomeStrip({
  locale,
  summary,
}: {
  locale: string;
  summary: Pick<HomeSummary, "date" | "timeline">;
}) {
  const t = useTranslations("home");
  const calendar = useTranslations("calendar");
  const { date, timeline } = summary;
  const name = (stay: HomeStay) => stay.guestName ?? calendar("guestOf", { channel: stay.channel });
  const empty = timeline.rows.every((row) => row.stays.length === 0);
  return (
    <section className="card screen-card home-strip" aria-labelledby="home-strip">
      <h2 id="home-strip">{t("strip.title")}</h2>
      {empty ? (
        <p className="muted">{t("strip.empty")}</p>
      ) : (
        <>
          <div className="home-strip-row home-strip-days" aria-hidden="true">
            <span />
            <div className="home-strip-track">
              {stripDays(locale, date).map((day, index) => (
                <span
                  key={day.date}
                  className={index === 0 ? "home-strip-day home-strip-today" : "home-strip-day"}
                  style={{ gridColumn: `${index * 2 + 1} / span 2` }}
                >
                  {day.initial}
                  <b>{day.number}</b>
                </span>
              ))}
            </div>
          </div>
          {timeline.rows.map((row) => (
            <div key={row.propertyId} className="home-strip-row">
              <h3 className="home-strip-house">{row.propertyName}</h3>
              <ul className="home-strip-track">
                {row.stays.length === 0 ? (
                  <li className="visually-hidden">{t("strip.none")}</li>
                ) : null}
                {stripBars(row.stays, date).map((bar) => {
                  const { stay } = bar;
                  const shown = [
                    name(stay),
                    stay.guests === null ? null : t("movements.guests", { count: stay.guests }),
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  const style: CSSProperties = {
                    gridColumn: `${bar.start} / ${bar.end}`,
                    gridRow: bar.lane,
                  };
                  return (
                    <li key={stay.stayId} style={style}>
                      <Link
                        className={[
                          "home-bar",
                          stay.mayBeBlock ? "home-bar-block" : "",
                          bar.cutStart ? "calendar-cut-start" : "",
                          bar.cutEnd ? "calendar-cut-end" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        href={`/${locale}/calendar/stays/${stay.stayId}`}
                        // Starts with the text it shows (WCAG 2.5.3), then what the bar draws.
                        aria-label={[
                          shown,
                          `${formatShortDay(locale, stay.checkInDate)} → ${formatShortDay(locale, stay.checkoutDate)}`,
                          stay.guestName ? stay.channel : null,
                          stay.mayBeBlock ? calendar("mayBeBlock") : null,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      >
                        {shown}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </>
      )}
      {timeline.moreHouses > 0 ? (
        <p className="home-strip-more">
          <Link href={`/${locale}/calendar`}>
            {t("strip.more", { count: timeline.moreHouses })}
          </Link>
        </p>
      ) : null}
    </section>
  );
}
