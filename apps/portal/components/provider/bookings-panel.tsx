"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderBookingList,
  ProviderBookingListView,
  ProviderBookingRow,
} from "@guidesk/contracts";
import { todayIn } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { formatLongDay } from "@/lib/provider/format";
import { BookingDetail } from "./booking-detail";
import { bookingStatusClass, bookingStatusText, bookingWhen } from "./booking-text";
import { useProvider } from "./provider-context";

const VIEWS: readonly ProviderBookingListView[] = ["answer", "upcoming", "past"];

type Lists = Record<ProviderBookingListView, ProviderBookingRow[]>;
type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; lists: Lists };

/**
 * Reservas (spec 030 P6, FR-010 to FR-012): «Por responder», «Próximas» and «Pasadas sin compra».
 * On a phone the list and a booking are two pages; from 1024 px the list stays on the left and the
 * chosen booking opens on the right.
 */
export function BookingsPanel({ selectedId }: { selectedId?: string }) {
  const t = useTranslations("provider.bookings");
  const gate = useTranslations("provider.gate");
  const { locale, business } = useProvider();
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

  const row = (item: ProviderBookingRow, view: ProviderBookingListView) => {
    const when = bookingWhen(locale, item.date, item.time);
    const party = item.party !== null ? ` · ${t("party", { count: item.party })}` : "";
    return (
      <li key={item.id} className={item.id === selectedId ? "is-selected" : undefined}>
        <Link
          href={`/${locale}/provider/bookings/${item.id}`}
          aria-current={item.id === selectedId ? "page" : undefined}
        >
          <span className="booking-row-when">
            {when}
            {party}
          </span>
          {view === "answer" ? (
            <span className="booking-row-action">{t("respond")} ›</span>
          ) : (
            <span className={bookingStatusClass(item)}>{bookingStatusText(t, locale, item)}</span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <div className={selectedId ? "provider-bookings has-selection" : "provider-bookings"}>
      <div className="provider-bookings-lists">
        <header>
          <h1>{t("title")}</h1>
          <p className="muted">
            {t("subtitle", {
              business: business.name,
              date: formatLongDay(locale, todayIn(business.timeZone)),
            })}
          </p>
        </header>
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
        {state.kind === "ready"
          ? VIEWS.map((view) => (
              <section key={view} className="card" aria-labelledby={`bookings-${view}`}>
                <h2 id={`bookings-${view}`}>
                  {view === "answer"
                    ? t("answerCount", { count: state.lists.answer.length })
                    : t(`lists.${view}`)}
                </h2>
                {state.lists[view].length === 0 ? (
                  <p className="muted">{t(`empty.${view}`)}</p>
                ) : (
                  <ul className="provider-rows booking-rows">
                    {state.lists[view].map((item) => row(item, view))}
                  </ul>
                )}
              </section>
            ))
          : null}
        <p className="muted">{t("auditNote")}</p>
      </div>
      <div className="provider-bookings-detail">
        {selectedId ? (
          <BookingDetail bookingId={selectedId} onAnswered={() => void load()} />
        ) : (
          <p className="muted booking-pick">{t("pick")}</p>
        )}
      </div>
    </div>
  );
}
