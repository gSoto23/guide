"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  MemberServiceRequest,
  RequestsMonthSummary,
  ServiceRequestPage,
} from "@guidesk/contracts";
import { askedDay, costaRicaMonth, monthTitle } from "@/lib/extras";
import { useWide } from "@/lib/use-wide";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { ExtrasHeader } from "./extras-header";
import { HouseFilter, useExtrasHouses } from "./house-filter";
import { useRequestText } from "./request-row";
import { approvedAmounts } from "./requests-month";

const BADGE: Record<MemberServiceRequest["status"], string> = {
  // FR-035: status colors by meaning; the text always names the status.
  waiting: "badge badge-waiting",
  confirmed: "badge badge-success",
  declined: "badge badge-neutral",
  cancelled: "badge badge-neutral",
  host_cancelled: "badge badge-neutral",
  expired: "badge badge-waiting",
};

/** The requests in the order they came, cut where the month the guest asked in changes. */
export function byMonth(items: MemberServiceRequest[]): [string, MemberServiceRequest[]][] {
  const months: [string, MemberServiceRequest[]][] = [];
  for (const item of items) {
    const month = costaRicaMonth(item.createdAt);
    const last = months[months.length - 1];
    if (last && last[0] === month) last[1].push(item);
    else months.push([month, [item]]);
  }
  return months;
}

const requestName = (request: MemberServiceRequest) =>
  request.quantity > 1 ? `${request.name} × ${request.quantity}` : request.name;

/** The answer as a status pill, with the reason the guest was given. */
function Answer({ request }: { request: MemberServiceRequest }) {
  const t = useTranslations("requests");
  return (
    <>
      <span className={BADGE[request.status]}>{t(`status.${request.status}`)}</span>
      {request.reasonCode ? (
        <span className="history-reason">
          {t(`reasons.${request.reasonCode}`)}
          {request.reasonText ? `: ${request.reasonText}` : ""}
        </span>
      ) : null}
    </>
  );
}

/** Only what was approved keeps its price; the rest shows it struck through. */
function Price({ request, locale }: { request: MemberServiceRequest; locale: string }) {
  const { price } = useRequestText(request, locale);
  return request.status === "confirmed" ? <>{price}</> : <s>{price}</s>;
}

/**
 * One month of «Historial» (spec 039, drawings 19 and 21): its name and what was approved in it,
 * then a table from 1024 px (asked on, extra, house and guest, answer, price) and a list on a phone,
 * where only what wasn't approved names its answer.
 */
export function HistoryMonth({
  locale,
  month,
  items,
  summary,
  wide,
  first,
  now = Date.now(),
}: {
  locale: string;
  month: string;
  items: MemberServiceRequest[];
  summary: RequestsMonthSummary | null;
  wide: boolean;
  /** The first month's table shows its column names; the next ones keep them for screen readers. */
  first: boolean;
  now?: number;
}) {
  const t = useTranslations("requests");
  const id = useId();
  const where = (request: MemberServiceRequest) =>
    [request.propertyName, request.stay.guestName].filter(Boolean).join(" · ");
  return (
    <section className="history-month" aria-labelledby={id}>
      <div className="history-head">
        <h2 id={id}>{monthTitle(month, locale, now)}</h2>
        {summary && summary.approvedAmounts.length > 0 ? (
          <p>{t("historyApproved", { amounts: approvedAmounts(locale, summary) })}</p>
        ) : null}
      </div>
      {wide ? (
        <div className="history-card">
          <table className={first ? "data-table history-table" : "data-table history-table later"}>
            <thead>
              <tr>
                <th scope="col">{t("columns.asked")}</th>
                <th scope="col">{t("columns.extra")}</th>
                <th scope="col">{t("columns.where")}</th>
                <th scope="col">{t("columns.answer")}</th>
                <th scope="col" className="num">
                  {t("columns.price")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((request) => (
                <tr key={request.id}>
                  <td className="muted">{askedDay(request.createdAt, locale, now)}</td>
                  <th scope="row">{requestName(request)}</th>
                  <td className="muted">{where(request)}</td>
                  <td>
                    <Answer request={request} />
                  </td>
                  <td className="num">
                    <Price request={request} locale={locale} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="list-plain extras-history-list">
          {items.map((request) => (
            <li key={request.id}>
              <div>
                <h3>{requestName(request)}</h3>
                <p className="request-line">
                  {[askedDay(request.createdAt, locale, now), where(request)].join(" · ")}
                </p>
                {request.status === "confirmed" ? null : (
                  <p className="history-answer">
                    <Answer request={request} />
                  </p>
                )}
              </div>
              <strong className="request-price">
                <Price request={request} locale={locale} />
              </strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Extras › Historial (spec 039, drawings 19 and 21; FR-030): every answered or expired request,
 * the newest asked first, by month, with what was approved in each month of the chosen house or of
 * all of them.
 */
export function ExtrasHistory({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const wide = useWide();
  const { houses, propertyId, choose } = useExtrasHouses(workspace);
  const id = useId();
  const lang = locale === "en" ? "en" : "es";
  const [page, setPage] = useState<ServiceRequestPage | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [summaries, setSummaries] = useState<Record<string, RequestsMonthSummary>>({});
  const [failed, setFailed] = useState(false);

  const query = useCallback(
    (before?: string) => {
      const params = new URLSearchParams({ status: "decided", lang });
      if (propertyId) params.set("propertyId", propertyId);
      if (before) params.set("before", before);
      return `/service-requests?${params.toString()}`;
    },
    [lang, propertyId],
  );

  useEffect(() => {
    if (!workspace || propertyId === null) return;
    const controller = new AbortController();
    setPage(null);
    setSummaries({});
    workspace.api
      .get<ServiceRequestPage>(query(), controller.signal)
      .then((next) => {
        setPage(next);
        setWaiting(next.waiting);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, query, propertyId]);

  // Each month shown gets its approved amounts once, for the chosen house; a later page only asks
  // for the months it adds, and an answer for a house no longer chosen is dropped.
  const months = page ? byMonth(page.items) : [];
  const asked = useRef<{ propertyId: string | null; months: Set<string> }>({
    propertyId,
    months: new Set(),
  });
  useEffect(() => {
    if (!workspace || !page) return;
    if (asked.current.propertyId !== propertyId) asked.current = { propertyId, months: new Set() };
    const current = asked.current;
    for (const [month] of byMonth(page.items)) {
      if (current.months.has(month)) continue;
      current.months.add(month);
      const params = new URLSearchParams({ month });
      if (propertyId) params.set("propertyId", propertyId);
      workspace.api
        .get<RequestsMonthSummary>(`/service-requests/summary?${params.toString()}`)
        .then((summary) => {
          if (asked.current === current) setSummaries((all) => ({ ...all, [month]: summary }));
        })
        .catch(() => undefined);
    }
  }, [workspace, page, propertyId]);

  if (!workspace) return null;

  async function more() {
    if (!workspace || !page?.next) return;
    const next = await workspace.api.get<ServiceRequestPage>(query(page.next));
    setPage({ ...next, items: [...page.items, ...next.items] });
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <ExtrasHeader
        locale={locale}
        current="history"
        waiting={waiting}
        titleId={`${id}-title`}
        propertyId={propertyId ?? ""}
        canAdd={workspace.canManage}
        filter={<HouseFilter houses={houses} propertyId={propertyId ?? ""} onChoose={choose} />}
      />
      {failed ? (
        <p className="alert alert-error" role="alert">
          {errors("internal_error")}
        </p>
      ) : !page ? (
        <LoadingSkeleton label={t("historyLoading")} />
      ) : page.items.length === 0 ? (
        <p className="extras-none">{t("emptyDecided")}</p>
      ) : (
        <>
          {months.map(([month, items], index) => (
            <HistoryMonth
              key={month}
              locale={locale}
              month={month}
              items={items}
              summary={summaries[month] ?? null}
              wide={wide}
              first={index === 0}
            />
          ))}
          {page.next ? (
            <p className="extras-more">
              <button type="button" className="button button-secondary" onClick={() => void more()}>
                {t("more")}
              </button>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
