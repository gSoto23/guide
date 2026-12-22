"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "../shell/page-header";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
} from "react";
import { useTranslations } from "next-intl";
import type { CalendarResponse, CalendarStay } from "@guidesk/contracts";
import { PlatformMark } from "@guidesk/ui";
import {
  activeFilters,
  agenda,
  barSpan,
  daysInMonth,
  DEFAULT_FILTERS,
  loadFilters,
  monthOf,
  monthRange,
  monthWeeks,
  saveFilters,
  todayIn,
  weekendDays,
  type CalendarFilters,
  type Month,
} from "@/lib/calendar";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { MonthBar } from "./month-bar";
import { FilterControls, FiltersSheet } from "./calendar-filters";
import { CalendarLegend, channelName } from "./calendar-legend";

/** Only with one house chosen, under its month; loaded then (Performance Budget). */
const HouseCalendars = dynamic(() => import("./house-calendars").then((m) => m.HouseCalendars), {
  ssr: false,
});

/** Below this width the calendar is a list of arrivals and departures (FR-003, spec 036a US2). */
const NARROW = "(max-width: 767px)";

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(NARROW);
    setNarrow(query.matches);
    const listener = (event: MediaQueryListEvent) => setNarrow(event.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);
  return narrow;
}

/** A stay's details, shown on hover and focus and read as the bar's name (spec 036a FR-004). */
interface Tip {
  lines: string[];
  left: number;
  top: number;
  above: boolean;
}

type ShowTip = (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>, lines: string[]) => void;
/** Hides the details: at once (blur), or `soon` so the pointer can move onto them (WCAG 1.4.13). */
type HideTip = (soon?: boolean) => void;

/**
 * The stay calendar (feature 018 US1, spec 036a): every stay Guidesk knows, read-only. All
 * properties as rows of bars on wide screens, one property as a month grid, and arrivals and
 * departures by day on phones. Filters stay on this device. Each stay opens its stay view. With one
 * house chosen, its calendar links and upcoming stays follow the month (founder 2026-12-16).
 */
export function CalendarView({ locale }: { locale: string }) {
  const t = useTranslations("calendar");
  const workspace = useWorkspace();
  const narrow = useNarrow();
  const [month, setMonth] = useState<Month>(() => monthOf(todayIn()));
  const [filters, setFilters] = useState<CalendarFilters>(DEFAULT_FILTERS);
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped when the house's blocks change its stays, so the month reads them again.
  const [version, setVersion] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const [headerHeight, setHeaderHeight] = useState(0);
  const toolbar = useRef<HTMLDivElement>(null);
  const api = workspace?.api;
  const workspaceId = workspace?.workspaceId;
  // The workspace whose saved filters are loaded; the month waits for them, so it loads once.
  const [filtersFor, setFiltersFor] = useState<string | null>(null);

  // A house’s «Calendario» tab opens the calendar filtered to it (spec 032a FR-014). The saved
  // filters are the workspace's own, read again after a switch (spec 041 FR-020).
  useEffect(() => {
    if (!workspaceId) return;
    const saved = loadFilters(workspaceId);
    const propertyId = new URLSearchParams(window.location.search).get("propertyId");
    setFilters(propertyId ? { ...saved, propertyId } : saved);
    setFiltersFor(workspaceId);
  }, [workspaceId]);

  useEffect(() => {
    if (!api || !workspaceId || filtersFor !== workspaceId) return;
    const controller = new AbortController();
    const { from, to } = monthRange(month);
    const params = new URLSearchParams({ from, to });
    if (filters.propertyId) params.set("propertyId", filters.propertyId);
    if (filters.channel) params.set("channel", filters.channel);
    if (filters.cancelled) params.set("cancelled", "true");
    setFailed(false);
    api
      .get<CalendarResponse>(`/calendar?${params.toString()}`, controller.signal)
      .then((next) => {
        // A filtered house that does not come back is gone, or another workspace's: drop it and
        // load every house, instead of saying there are none (spec 041 FR-020).
        const { propertyId } = filters;
        if (propertyId && !next.properties.some((house) => house.id === propertyId)) {
          update({ ...filters, propertyId: "" });
          return;
        }
        setData(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          // A property that no longer exists in a saved filter: fall back to all properties.
          if (filters.propertyId) update({ ...filters, propertyId: "" });
          else setFailed(true);
        }
      });
    return () => controller.abort();
  }, [api, workspaceId, filtersFor, month, filters, version]);

  // On a phone the month bar stays under the app's header while the list scrolls (FR-011).
  useEffect(() => {
    if (!narrow) return;
    setHeaderHeight(document.querySelector<HTMLElement>(".app-header")?.offsetHeight ?? 0);
  }, [narrow]);

  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  // The details close on scroll and on Escape, like any tooltip (WCAG 1.4.13).
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("keydown", escape);
    };
  }, [tip]);

  function update(next: CalendarFilters) {
    setFilters(next);
    if (workspaceId) saveFilters(workspaceId, next);
  }

  // Leaving a bar waits a moment, so the pointer can cross the gap onto the details and stay
  // there (WCAG 1.4.13, hoverable); leaving the details or the bar's focus hides them.
  const keepTip = () => window.clearTimeout(hideTimer.current);
  const hideTip: HideTip = (soon = false) => {
    keepTip();
    if (soon) hideTimer.current = window.setTimeout(() => setTip(null), 150);
    else setTip(null);
  };

  const showTip: ShowTip = (event, lines) => {
    keepTip();
    const rect = event.currentTarget.getBoundingClientRect();
    const above = rect.bottom + 140 > window.innerHeight;
    setTip({
      lines,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 328)),
      top: above ? rect.top - 6 : rect.bottom + 6,
      above,
    });
  };

  const channels = useMemo(
    () => [...new Set((data?.stays ?? []).map((stay) => stay.channel))].sort(),
    [data],
  );
  const controls = (
    <FilterControls
      filters={filters}
      properties={data?.properties ?? []}
      channels={channels}
      onChange={update}
    />
  );
  const count = activeFilters(filters);

  return (
    <>
      <PageHeader title={t("title")} help={t("intro")} />
      <div
        ref={toolbar}
        className="toolbar calendar-toolbar"
        style={narrow ? { top: headerHeight } : undefined}
      >
        <MonthBar locale={locale} month={month} onMonth={setMonth} />
        {narrow ? (
          <button
            type="button"
            className="button button-secondary button-small calendar-filters-button"
            onClick={() => setSheet(true)}
          >
            {count > 0 ? t("filtersCount", { count }) : t("filters")}
          </button>
        ) : (
          controls
        )}
      </div>
      {narrow && sheet ? (
        <FiltersSheet onClose={() => setSheet(false)}>{controls}</FiltersSheet>
      ) : null}
      {failed ? (
        <p className="alert alert-error" role="alert">
          {t("error")}
        </p>
      ) : !data ? (
        <LoadingSkeleton label={t("loading")} />
      ) : data.properties.length === 0 ? (
        <p className="muted">{t("noProperties")}</p>
      ) : narrow ? (
        <Agenda
          locale={locale}
          month={month}
          stays={data.stays}
          names={data.properties}
          offset={() => headerHeight + (toolbar.current?.offsetHeight ?? 0)}
        />
      ) : (
        <>
          {filters.propertyId ? (
            <MonthGrid locale={locale} month={month} data={data} onTip={showTip} onHide={hideTip} />
          ) : (
            <Timeline locale={locale} month={month} data={data} onTip={showTip} onHide={hideTip} />
          )}
          <CalendarLegend />
        </>
      )}
      <p className="muted calendar-note">{t("readOnly")}</p>
      {filters.propertyId && data?.properties.some(({ id }) => id === filters.propertyId) ? (
        <HouseCalendars
          key={filters.propertyId}
          locale={locale}
          propertyId={filters.propertyId}
          onStaysChanged={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {tip ? (
        <div
          className={`calendar-tip${tip.above ? " calendar-tip-above" : ""}`}
          style={{ left: tip.left, top: tip.top }}
          aria-hidden="true"
          onMouseEnter={keepTip}
          onMouseLeave={() => hideTip()}
        >
          {tip.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
      ) : null}
    </>
  );
}

function guestName(t: ReturnType<typeof useTranslations>, stay: CalendarStay): string {
  return stay.guestName ?? t("guestOf", { channel: channelName(t, stay.channel) });
}

/** Marks with a visible symbol and a label, never color alone (FR-023). */
function markList(
  t: ReturnType<typeof useTranslations>,
  stay: CalendarStay,
): { symbol: string; label: string }[] {
  const marks: { symbol: string; label: string }[] = [];
  if (stay.status === "cancelled") marks.push({ symbol: "✕", label: t("cancelled") });
  if (stay.mayBeBlock) marks.push({ symbol: "?", label: t("mayBeBlock") });
  if (stay.marks.waitingRequests > 0) {
    marks.push({
      symbol: `◷${stay.marks.waitingRequests}`,
      label: t("markWaiting", { count: stay.marks.waitingRequests }),
    });
  }
  if (stay.marks.confirmedExtras > 0) {
    marks.push({
      symbol: `+${stay.marks.confirmedExtras}`,
      label: t("markExtras", { count: stay.marks.confirmedExtras }),
    });
  }
  if (stay.marks.linkOpened) marks.push({ symbol: "✓", label: t("markLink") });
  return marks;
}

/** The lines of a stay's details: name, house and dates, guests and channel, then its marks. */
function stayDetails(
  t: ReturnType<typeof useTranslations>,
  locale: string,
  stay: CalendarStay,
  house: string,
): string[] {
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const date = (value: string) => day.format(new Date(`${value}T12:00:00Z`));
  return [
    guestName(t, stay),
    `${house} · ${date(stay.checkInDate)} → ${date(stay.checkoutDate)}`,
    stay.guestCount
      ? `${t("guests", { count: stay.guestCount })} · ${channelName(t, stay.channel)}`
      : channelName(t, stay.channel),
    ...markList(t, stay).map((mark) => mark.label),
  ];
}

function StayLabel({ stay }: { stay: CalendarStay }) {
  const t = useTranslations("calendar");
  return (
    <>
      <span className="calendar-guest">{guestName(t, stay)}</span>
      {stay.guestCount ? (
        <span className="calendar-count"> · {t("guests", { count: stay.guestCount })}</span>
      ) : null}
    </>
  );
}

/**
 * The marks as symbols on a bar, kept at its right while the name is cut first; the bar's name and
 * its details carry their labels.
 */
function Marks({ stay }: { stay: CalendarStay }) {
  const t = useTranslations("calendar");
  const marks = markList(t, stay);
  if (marks.length === 0) return null;
  return (
    <span className="calendar-marks" aria-hidden="true">
      {marks.map((mark) => (
        <span key={mark.label} className="calendar-mark">
          {mark.symbol}
        </span>
      ))}
    </span>
  );
}

/** The marks as short text chips, on a phone (spec 036a FR-014). */
function Tags({ stay }: { stay: CalendarStay }) {
  const t = useTranslations("calendar");
  const marks = markList(t, stay);
  if (marks.length === 0) return null;
  return (
    <span className="calendar-tags">
      {marks.map((mark) => (
        <span key={mark.label} className="calendar-tag">
          {mark.label}
        </span>
      ))}
    </span>
  );
}

function stayClass(stay: CalendarStay): string {
  return [
    "calendar-bar",
    stay.mayBeBlock ? "calendar-bar-block" : "",
    stay.status === "cancelled" ? "calendar-bar-cancelled" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * A bar that opens the stay, its platform's mark first (spec 040 item 16); its details show on
 * hover and focus. Its name starts with the text it shows, then the details with the platform's
 * name (WCAG 2.5.3, label in name; the mark is never the only sign of the platform).
 */
function StayLink({
  locale,
  stay,
  house,
  className,
  onTip,
  onHide,
}: {
  locale: string;
  stay: CalendarStay;
  house: string;
  className: string;
  onTip: ShowTip;
  onHide: HideTip;
}) {
  const t = useTranslations("calendar");
  const lines = stayDetails(t, locale, stay, house);
  const marked = markList(t, stay).length > 0;
  const shown = `${guestName(t, stay)}${
    stay.guestCount ? ` · ${t("guests", { count: stay.guestCount })}` : ""
  }`;
  const details = [
    lines[1],
    channelName(t, stay.channel),
    ...markList(t, stay).map((mark) => mark.label),
  ];
  return (
    <Link
      href={`/${locale}/calendar/stays/${stay.id}`}
      className={marked ? `${className} calendar-bar-marked` : className}
      aria-label={[shown, ...details].join(", ")}
      onMouseEnter={(event) => onTip(event, lines)}
      onFocus={(event) => onTip(event, lines)}
      onMouseLeave={() => onHide(true)}
      onBlur={() => onHide()}
    >
      <PlatformMark channel={stay.channel} />
      <span className="calendar-name">
        <StayLabel stay={stay} />
      </span>
      <Marks stay={stay} />
      {marked ? <span className="calendar-dot" aria-hidden="true" /> : null}
    </Link>
  );
}

/** The shaded weekend columns of a month, as a background for every row (FR-003). */
function weekendShade(month: Month, days: number): string {
  const stops = weekendDays(month).flatMap((day) => {
    const from = ((day - 1) / days) * 100;
    const to = (day / days) * 100;
    return [
      `transparent ${from}%`,
      `var(--calendar-weekend) ${from}%`,
      `var(--calendar-weekend) ${to}%`,
      `transparent ${to}%`,
    ];
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

function Timeline({
  locale,
  month,
  data,
  onTip,
  onHide,
}: {
  locale: string;
  month: Month;
  data: CalendarResponse;
  onTip: ShowTip;
  onHide: HideTip;
}) {
  const t = useTranslations("calendar");
  const days = daysInMonth(month);
  const today = todayIn();
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const style = {
    "--days": days.length,
    "--weekends": weekendShade(month, days.length),
  } as CSSProperties;
  return (
    <div className="calendar-scroll">
      <div className="calendar-timeline" style={style}>
        <div className="calendar-row calendar-head">
          <span className="calendar-prop" />
          <div className="calendar-track">
            {days.map((day) => (
              <span
                key={day}
                className={`calendar-day${day === today ? " calendar-today" : ""}`}
                aria-hidden="true"
              >
                <span className="calendar-day-initial">
                  {weekday.format(new Date(`${day}T12:00:00Z`))}
                </span>
                {Number(day.slice(8, 10))}
              </span>
            ))}
          </div>
        </div>
        {data.properties.map((item) => {
          const stays = data.stays.filter((stay) => stay.propertyId === item.id);
          return (
            <div key={item.id} className="calendar-row">
              <span className="calendar-prop">{item.name}</span>
              <ul className="calendar-track">
                {stays.length === 0 ? <li className="calendar-empty muted">{t("empty")}</li> : null}
                {stays.map((stay) => {
                  const span = barSpan(stay, month);
                  if (!span) return null;
                  return (
                    <li
                      key={stay.id}
                      className="calendar-cell"
                      style={{ gridColumn: `${span.start} / ${span.end + 1}` }}
                    >
                      <StayLink
                        locale={locale}
                        stay={stay}
                        house={item.name}
                        className={`${stayClass(stay)}${span.cutStart ? " calendar-cut-start" : ""}${span.cutEnd ? " calendar-cut-end" : ""}`}
                        onTip={onTip}
                        onHide={onHide}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * One house's month (spec 040 item 16): the weeks, Monday first, and each stay's nights as one
 * continuous bar per week, its platform's mark first, in lanes so stays never cover each other.
 */
function MonthGrid({
  locale,
  month,
  data,
  onTip,
  onHide,
}: {
  locale: string;
  month: Month;
  data: CalendarResponse;
  onTip: ShowTip;
  onHide: HideTip;
}) {
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(2031, 2, 3 + index, 12)),
    ),
  );
  const today = todayIn();
  const house = (stay: CalendarStay) =>
    data.properties.find((item) => item.id === stay.propertyId)?.name ?? "";
  return (
    <div className="calendar-grid">
      {weekdays.map((name, index) => (
        <span
          key={name}
          className={`calendar-weekday${index >= 5 ? " calendar-weekend" : ""}`}
          aria-hidden="true"
        >
          {name}
        </span>
      ))}
      {monthWeeks(data.stays, month).map((week) => (
        <div key={week.days.find(Boolean)} className="calendar-week">
          {week.days.map((day, index) =>
            day ? (
              <span
                key={day}
                className={[
                  "calendar-date",
                  day === today ? "calendar-today" : "",
                  index >= 5 ? "calendar-weekend" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ gridColumn: index + 1 }}
              >
                <span className="calendar-date-number">{Number(day.slice(8, 10))}</span>
              </span>
            ) : (
              <span
                key={`blank-${index}`}
                className="calendar-blank"
                style={{ gridColumn: index + 1 }}
                aria-hidden="true"
              />
            ),
          )}
          {week.bars.length > 0 ? (
            <ul className="calendar-week-bars">
              {week.bars.map((bar) => (
                <li
                  key={bar.stay.id}
                  className="calendar-cell"
                  style={{ gridColumn: `${bar.start} / ${bar.end + 1}`, gridRow: bar.lane + 1 }}
                >
                  <StayLink
                    locale={locale}
                    stay={bar.stay}
                    house={house(bar.stay)}
                    className={`${stayClass(bar.stay)}${bar.cutStart ? " calendar-cut-start" : ""}${bar.cutEnd ? " calendar-cut-end" : ""}`}
                    onTip={onTip}
                    onHide={onHide}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * The phone list (spec 036a US2): only days with an arrival or a departure, opening at today (or
 * the next day with an entry) right under the month bar. Each entry: the platform's mark, «Llega
 * Ana», then the platform and the house (spec 040 item 16).
 */
function Agenda({
  locale,
  month,
  stays,
  names,
  offset,
}: {
  locale: string;
  month: Month;
  stays: CalendarStay[];
  names: { id: string; name: string }[];
  offset: () => number;
}) {
  const t = useTranslations("calendar");
  const days = agenda(stays, month);
  const list = useRef<HTMLOListElement>(null);
  const scrolled = useRef("");
  const today = todayIn();
  const key = `${month.year}-${month.month}`;
  const isCurrent = key === `${monthOf(today).year}-${monthOf(today).month}`;
  const propertyName = (id: string) => names.find((item) => item.id === id)?.name ?? "";

  useEffect(() => {
    if (!isCurrent || scrolled.current === key || !list.current) return;
    // An address that names a block under the list opens there, not at today.
    if (window.location.hash) return;
    scrolled.current = key;
    const items = [...list.current.querySelectorAll<HTMLElement>("[data-date]")];
    const target =
      items.find((item) => (item.dataset.date ?? "") >= today) ?? items[items.length - 1];
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - offset() - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  }, [isCurrent, key, today, offset, days.length]);

  if (days.length === 0) return <p className="muted">{t("empty")}</p>;
  const labels = { arrival: t("arrives"), departure: t("leaves"), inHouse: t("inHouse") };
  return (
    <ol className="calendar-agenda" ref={list}>
      {days.map((day) => (
        <li key={day.date} data-date={day.date}>
          <h3>
            {new Intl.DateTimeFormat(locale, {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            })
              .format(new Date(`${day.date}T12:00:00Z`))
              .replace(/^./, (first) => first.toLocaleUpperCase())}
            {day.date === today ? <span className="calendar-today-badge">{t("today")}</span> : null}
          </h3>
          <ul>
            {day.entries.map(({ kind, stay }) => (
              <li key={`${kind}-${stay.id}`}>
                <Link
                  href={`/${locale}/calendar/stays/${stay.id}`}
                  className={`${stayClass(stay)} calendar-entry`}
                >
                  <PlatformMark channel={stay.channel} size={20} />
                  <span className="calendar-entry-body">
                    <span>
                      <span className="calendar-agenda-kind">{labels[kind]}</span>{" "}
                      <span className="calendar-guest">{guestName(t, stay)}</span>
                    </span>
                    <span className="calendar-entry-sub">
                      {channelName(t, stay.channel)} · {propertyName(stay.propertyId)}
                    </span>
                    <Tags stay={stay} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
