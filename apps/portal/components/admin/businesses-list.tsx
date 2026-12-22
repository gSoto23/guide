"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { BusinessList, BusinessListItem } from "@guidesk/contracts";
import { chevron, Icon, plus } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import {
  filterBusinesses,
  listStateOf,
  missingLabels,
  NO_ZONE,
  STATUS_FILTERS,
  statusBadgeClass,
  type StatusFilter,
} from "@/lib/admin/businesses";
import { formatColones, formatMonthName, formatPercent } from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";
import { AdminFilters } from "./admin-filters";

/**
 * «Comercios» (spec 027 US2, screen A2; spec 039 drawings 02 and 12): every business of the
 * network with its photo, category and zone, the guest's discount, what it pays, this month's
 * sales and its state, filtered by state, zone and name. A table from 1024 px, cards on a phone.
 * A business opens with a full load: its page holds the pin picker, with its own CSP and
 * geolocation permission (spec 026 research R10).
 */
export function BusinessesList({ locale }: { locale: string }) {
  const t = useTranslations("admin.businesses");
  const zoneId = useId();
  const searchId = useId();
  const checkAccess = useAdminAccessCheck();
  const [list, setList] = useState<BusinessList | null>(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<StatusFilter>("all");
  const [zone, setZone] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<BusinessList>("/api/v1/admin/businesses?status=all", {
      signal: controller.signal,
    }).then(
      (next) => {
        if (controller.signal.aborted) return;
        setList(next);
        setFailed(false);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setFailed(true);
        void checkAccess(error);
      },
    );
    return () => controller.abort();
  }, [checkAccess]);

  const base = `/${locale}/admin/businesses`;
  const { counts, shown } = filterBusinesses(list?.items ?? [], { state, zone, search });
  const zones = [
    ...new Map(
      (list?.items ?? []).flatMap((item) => (item.zone ? [[item.zone.id, item.zone.name]] : [])),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], locale));
  const withoutZone = list?.items.some((item) => item.zone === null) ?? false;
  const percent = (bp: number | undefined) => (bp === undefined ? "—" : formatPercent(locale, bp));
  const place = (item: BusinessListItem) =>
    `${t(`form.categories.${item.category}`)} · ${item.zone?.name ?? t("form.noZone")}`;
  const stateOf = (item: BusinessListItem) => {
    const listState = listStateOf(item);
    const detail =
      listState === "incomplete"
        ? t("missingLine", {
            items: new Intl.ListFormat(locale === "en" ? "en-US" : "es-CR", {
              type: "conjunction",
            }).format(missingLabels(item.missing).map((missing) => t(`missingItems.${missing}`))),
          })
        : listState === "active"
          ? null
          : item.statusReason;
    return (
      <>
        <span className={statusBadgeClass(listState)}>{t(`states.${listState}`)}</span>
        {detail ? <span className="business-state-detail">{detail}</span> : null}
      </>
    );
  };
  const thumb = (item: BusinessListItem) =>
    item.photoUrl ? (
      <img className="business-thumb" src={item.photoUrl} alt="" loading="lazy" />
    ) : (
      <span className="business-thumb business-thumb-empty" aria-hidden="true" />
    );

  return (
    <section aria-labelledby="businesses-title">
      <PageHeader
        title={t("title")}
        titleId="businesses-title"
        help={list ? t("inNetwork", { count: list.items.length - counts.out }) : undefined}
        action={
          <a className="button button-primary" href={`${base}/new`}>
            <Icon data={plus} size={18} />
            <span className="only-wide">{t("new")}</span>
            <span className="only-phone">{t("newShort")}</span>
          </a>
        }
      />
      <AdminFilters>
        <div className="segmented" role="group" aria-label={t("filterLabel")}>
          {STATUS_FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              className="button"
              aria-pressed={state === value}
              onClick={() => setState(value)}
            >
              {value === "warned" ? (
                <>
                  <span className="only-wide">{t("filters.warned")}</span>
                  <span className="only-phone">{t("filtersShort.warned")}</span>
                </>
              ) : (
                t(`filters.${value}`)
              )}{" "}
              <span className="segmented-count">{counts[value]}</span>
            </button>
          ))}
        </div>
        {zones.length > 0 || withoutZone ? (
          <div className="field filter-end">
            <label htmlFor={zoneId} className="visually-hidden">
              {t("zoneLabel")}
            </label>
            <select id={zoneId} value={zone} onChange={(event) => setZone(event.target.value)}>
              <option value="">{t("allZones")}</option>
              {zones.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
              {withoutZone ? <option value={NO_ZONE}>{t("form.noZone")}</option> : null}
            </select>
          </div>
        ) : null}
        <div className="field list-search business-search" role="search">
          <label htmlFor={searchId} className="visually-hidden">
            {t("search")}
          </label>
          <input
            id={searchId}
            type="search"
            autoComplete="off"
            maxLength={80}
            placeholder={t("search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </AdminFilters>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!list && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {list?.truncated ? (
        <p className="alert alert-info">{t("truncated", { count: list.items.length })}</p>
      ) : null}
      {list && shown.length === 0 ? (
        <p className="muted">{list.items.length === 0 ? t("empty") : t("emptyFilter")}</p>
      ) : null}
      {list && shown.length > 0 ? (
        <>
          <div className="card business-table-card">
            <table className="data-table business-table">
              <caption className="visually-hidden">{t("title")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("columns.business")}</th>
                  <th scope="col" className="num">
                    {t("columns.discount")}
                  </th>
                  <th scope="col" className="num">
                    {t("columns.commission")}
                  </th>
                  <th scope="col" className="num">
                    {t("columns.sales", { month: formatMonthName(locale, list.month) })}
                  </th>
                  <th scope="col">{t("columns.state")}</th>
                  <td aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <span className="business-cell">
                        {thumb(item)}
                        <span className="business-cell-text">
                          <a className="business-row-link" href={`${base}/${item.id}`}>
                            {item.name}
                          </a>
                          <span className="muted">{place(item)}</span>
                        </span>
                      </span>
                    </th>
                    <td className="num">{percent(item.offer?.guestDiscountBp)}</td>
                    <td className="num">{percent(item.offer?.businessPaysBp)}</td>
                    <td className="num">
                      <strong>{formatColones(locale, item.monthSalesCrc)}</strong>
                    </td>
                    <td className="business-state">{stateOf(item)}</td>
                    <td className="business-chevron" aria-hidden="true">
                      <Icon data={chevron} size={18} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="business-cards">
            {shown.map((item) => (
              <li key={item.id}>
                <a className="business-card" href={`${base}/${item.id}`}>
                  {thumb(item)}
                  <span className="business-cell-text">
                    <span className="business-card-name">{item.name}</span>
                    <span className="muted">{place(item)}</span>
                    <span className="business-card-facts">
                      <span className={statusBadgeClass(listStateOf(item))}>
                        {t(`states.${listStateOf(item)}`)}
                      </span>
                      <span className="muted">{formatColones(locale, item.monthSalesCrc)}</span>
                    </span>
                  </span>
                  <Icon data={chevron} size={18} className="business-card-chevron" />
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
