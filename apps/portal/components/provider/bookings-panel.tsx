"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderBookingList,
  ProviderBookingListView,
  ProviderBookingRow,
  ProviderBookingView,
} from "@guidesk/contracts";
import { addDays, todayIn } from "@guidesk/domain";
import { chevron, Icon } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import { startWithCapital } from "@/lib/home";
import { bookingPath, businessPath } from "@/lib/provider/api";
import {
  formatAgo,
  formatClock,
  formatShortDay,
  formatWeekdayDay,
  formatWeekdayShort,
} from "@/lib/provider/format";
import { BookingDetail } from "./booking-detail";
import { bookingRefusal, bookingStatusClass, bookingStatusText } from "./booking-text";
import { ProposeSheet } from "./propose-sheet";
import { useProvider } from "./provider-context";

const VIEWS: readonly ProviderBookingListView[] = ["answer", "upcoming", "past"];

type Lists = Record<ProviderBookingListView, ProviderBookingRow[]>;
type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; lists: Lists };

/**
 * «Mañana, 3:00 p. m.», «Jueves 24, 10:00 a. m.» or «Hoy» alone when the business doesn't ask
 * the time (spec 039 mockups).
 */
export function bookingDay(
  t: (key: "today" | "tomorrow" | "dayAt", values?: Record<string, string>) => string,
  locale: string,
  row: Pick<ProviderBookingRow, "date" | "time">,
  today: string,
): string {
  const day =
    row.date === today
      ? t("today")
      : row.date === addDays(today, 1)
        ? t("tomorrow")
        : // It starts the row's line, so its weekday is capitalized, «Jueves 24» (spec 039 FR-111).
          startWithCapital(formatWeekdayDay(locale, row.date));
  return row.time ? t("dayAt", { day, time: formatClock(locale, row.time) }) : day;
}

/**
 * Reservas (spec 030 P6, FR-010 to FR-012; spec 039 mockups): «Por responder» as cards answered in
 * place (Confirmar, Otra hora, No hay espacio), «Próximas» and «Pasadas sin compra» as rows. On a
 * phone the list and a booking are two pages; from 1024 px the list stays on the left and the
 * chosen booking opens on the right.
 */
export function BookingsPanel({ selectedId }: { selectedId?: string }) {
  const t = useTranslations("provider.bookings");
  const gate = useTranslations("provider.gate");
  const { business, refresh } = useProvider();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const read = await Promise.all(
        VIEWS.map((view) =>
          apiFetch<ProviderBookingList>(
            businessPath(business.businessId, `/bookings?view=${view}`),
          ),
        ),
      );
      setState({
        kind: "ready",
        lists: { answer: read[0]!.items, upcoming: read[1]!.items, past: read[2]!.items },
      });
    } catch {
      setState({ kind: "error" });
    }
  }, [business.businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const answered = useCallback(() => {
    void load();
    void refresh();
  }, [load, refresh]);

  return (
    <div className={selectedId ? "provider-bookings has-selection" : "provider-bookings"}>
      <div className="provider-bookings-lists">
        <h1>{t("title")}</h1>
        {state.kind === "loading" ? (
          <p className="muted" role="status">
            {t("title")}…
          </p>
        ) : null}
        {state.kind === "error" ? (
          <div className="card" role="alert">
            <p>{t("loadFailed")}</p>
            <button type="button" className="button button-secondary" onClick={() => void load()}>
              {gate("retry")}
            </button>
          </div>
        ) : null}
        {state.kind === "ready" ? (
          <>
            <section aria-labelledby="bookings-answer">
              <h2 id="bookings-answer" className="provider-section-title">
                {t("lists.answer")}
                {state.lists.answer.length > 0 ? (
                  <>
                    {" "}
                    <span className="provider-count">{state.lists.answer.length}</span>
                  </>
                ) : null}
              </h2>
              {state.lists.answer.length === 0 ? (
                <p className="card muted">{t("empty.answer")}</p>
              ) : (
                <ul className="booking-cards">
                  {state.lists.answer.map((item, index) => (
                    <AnswerCard
                      key={item.id}
                      row={item}
                      first={index === 0}
                      selected={item.id === selectedId}
                      onAnswered={answered}
                    />
                  ))}
                </ul>
              )}
            </section>
            {(["upcoming", "past"] as const).map((view) => (
              <section key={view} aria-labelledby={`bookings-${view}`}>
                <h2 id={`bookings-${view}`} className="provider-section-title">
                  {t(`lists.${view}`)}
                </h2>
                {state.lists[view].length === 0 ? (
                  <p className="card muted">{t(`empty.${view}`)}</p>
                ) : (
                  <ul className="card provider-list">
                    {state.lists[view].map((item) => (
                      <BookingRow key={item.id} row={item} selected={item.id === selectedId} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </>
        ) : null}
        <p className="provider-foot">{t("auditNote")}</p>
      </div>
      <div className="provider-bookings-detail">
        {selectedId ? (
          <BookingDetail bookingId={selectedId} onAnswered={() => void load()} />
        ) : (
          <p className="card muted booking-pick">{t("pick")}</p>
        )}
      </div>
    </div>
  );
}

/**
 * A booking to answer: when, how long since it arrived, the people, and the three answers. The
 * first card's «Confirmar» is the page's main action; the others are tinted (one primary a page).
 */
function AnswerCard({
  row,
  first,
  selected,
  onAnswered,
}: {
  row: ProviderBookingRow;
  first: boolean;
  selected: boolean;
  onAnswered: () => void;
}) {
  const t = useTranslations("provider.bookings");
  const { locale, business } = useProvider();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposing, setProposing] = useState<ProviderBookingView | null>(null);
  const when = bookingDay(t, locale, row, todayIn(business.timeZone));

  async function answer(action: "confirm" | "decline") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(bookingPath(business.businessId, row.id, action), { method: "POST" });
      onAnswered();
    } catch (refusal) {
      setError(bookingRefusal(t, locale, refusal));
      setBusy(false);
    }
  }

  async function propose() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setProposing(await apiFetch<ProviderBookingView>(bookingPath(business.businessId, row.id)));
    } catch (refusal) {
      setError(bookingRefusal(t, locale, refusal));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`card booking-card${selected ? " is-selected" : ""}`}>
      <div className="booking-card-head">
        <Link
          className="booking-card-when"
          href={`/${locale}/provider/bookings/${row.id}`}
          aria-current={selected ? "page" : undefined}
        >
          {when}
        </Link>
        <span className="badge badge-waiting">{formatAgo(locale, row.arrivedAt, Date.now())}</span>
      </div>
      {row.party !== null ? (
        <p className="provider-list-detail">{t("party", { count: row.party })}</p>
      ) : null}
      <div className="booking-card-actions">
        <button
          type="button"
          className={`button button-small ${first ? "button-primary" : "button-tint"}`}
          disabled={busy}
          onClick={() => void answer("confirm")}
        >
          {t("actions.confirm")}
          <span className="visually-hidden"> {when}</span>
        </button>
        <button
          type="button"
          className="button button-secondary button-small"
          disabled={busy}
          aria-haspopup="dialog"
          onClick={() => void propose()}
        >
          {t("actions.otherTime")}
          <span className="visually-hidden"> {when}</span>
        </button>
        <button
          type="button"
          className="button button-secondary button-small"
          disabled={busy}
          onClick={() => void answer("decline")}
        >
          {t("actions.decline")}
          <span className="visually-hidden"> {when}</span>
        </button>
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {proposing ? (
        <ProposeSheet
          booking={proposing}
          onClose={() => setProposing(null)}
          onProposed={() => {
            setProposing(null);
            onAnswered();
          }}
        />
      ) : null}
    </li>
  );
}

/** A coming or past booking: its day tile, time and people, how it stands, and a chevron. */
function BookingRow({ row, selected }: { row: ProviderBookingRow; selected: boolean }) {
  const t = useTranslations("provider.bookings");
  const { locale } = useProvider();
  const time = row.time ? formatClock(locale, row.time) : t("anyTime");
  return (
    <li className={`provider-list-row booking-row${selected ? " is-selected" : ""}`}>
      <Link
        href={`/${locale}/provider/bookings/${row.id}`}
        aria-current={selected ? "page" : undefined}
      >
        <span className="booking-date" aria-hidden="true">
          <span>{formatWeekdayShort(locale, row.date)}</span>
          <strong>{Number(row.date.slice(8, 10))}</strong>
        </span>
        <span className="provider-list-text">
          <span className="visually-hidden">{formatShortDay(locale, row.date)}, </span>
          <span className="provider-amount">
            {row.party !== null ? `${time} · ${t("party", { count: row.party })}` : time}
          </span>
          <span className={bookingStatusClass(row)}>{bookingStatusText(t, locale, row)}</span>
        </span>
        <Icon data={chevron} size={18} />
      </Link>
    </li>
  );
}
