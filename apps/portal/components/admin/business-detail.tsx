"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { BusinessDetail } from "@guidesk/contracts";
import { formatPhone, groupHours, WEEKDAYS } from "@guidesk/domain";
import { chat, clock, Icon, link, pencil, pin, type IconData } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import {
  closesNextDay,
  listStateOf,
  missingLabels,
  statusActions,
  statusBadgeClass,
  type BusinessStatus,
} from "@/lib/admin/businesses";
import { auditHref } from "@/lib/admin/audit";
import { focusSoon } from "@/lib/admin/focus";
import { formatColones, formatMonthName } from "@/lib/provider/format";
import { problemOf } from "@/lib/properties-api";
import { RowMenu } from "../row-menu";
import { BackLink } from "../shell/back-link";
import { useAdminAccessCheck } from "./admin-actions";
import { AccessList } from "./access-list";
import { OfferCard } from "./offer-editor";
import { PhotoManager } from "./photo-manager";
import { StatusDialog } from "./status-dialog";

/** Loaded on «Editar»: the address fields, pin picker and hours stay out of the first load. */
const BusinessForm = dynamic(() => import("./business-form").then((m) => m.BusinessForm), {
  ssr: false,
});

type LoadState = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready" };
type BusinessesT = ReturnType<typeof useTranslations<"admin.businesses">>;

/** How many history entries «Historial» shows before «Ver todo». */
const HISTORY_SHOWN = 3;

/**
 * The week on one line, matching days grouped (V1 FD 35): «Lun–Vie 08:00–17:00 · Sáb 09:00–13:00 ·
 * Dom cerrado».
 */
function hoursLine(hours: BusinessDetail["hours"], locale: string, t: BusinessesT): string {
  if (WEEKDAYS.every((day) => hours[day].length === 0)) return t("hours.none");
  const format = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const short = (day: (typeof WEEKDAYS)[number]) => {
    // 1 January 2024 was a Monday, the first of WEEKDAYS.
    const name = format.format(new Date(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(day))));
    return `${name.charAt(0).toLocaleUpperCase(locale)}${name.slice(1)}`.replace(".", "");
  };
  return groupHours(hours)
    .map(({ days, ranges }) => {
      const first = short(days[0]!);
      const run =
        days.length === WEEKDAYS.length
          ? t("hours.everyDay")
          : days.length === 1
            ? first
            : `${first}–${short(days.at(-1)!)}`;
      const times =
        ranges === "closed"
          ? t("hours.closed").toLocaleLowerCase(locale)
          : ranges
              .map(
                (range) =>
                  `${range.open}–${range.close}${closesNextDay(range) ? ` ${t("hours.nextDay")}` : ""}`,
              )
              .join(", ");
      return `${run} ${times}`;
    })
    .join(" · ");
}

/** One line of «Datos del comercio»: an icon, what it is, and a muted line under it. */
function Fact({ icon, title, detail }: { icon: IconData; title: ReactNode; detail?: ReactNode }) {
  return (
    <li className="home-task">
      <span className="home-task-icon business-fact-icon">
        <Icon data={icon} size={20} />
      </span>
      <span className="home-task-text">
        <span className="business-fact-title">{title}</span>
        {detail ? <span className="home-task-detail">{detail}</span> : null}
      </span>
    </li>
  );
}

/**
 * A business (spec 027 US2, screen A2; spec 039 drawing 03): its photo, state and contract, the
 * status actions in «…», then the offer, photos and data on the left, and this month's money, who
 * enters its panel (V1 FD 33, 34) and the latest admin records on the right. «Editar» opens the
 * same form as «Nuevo comercio».
 */
export function BusinessDetailView({
  locale,
  businessId,
  mapsKey,
  nonce,
}: {
  locale: string;
  businessId: string;
  mapsKey: string | null;
  nonce?: string;
}) {
  const t = useTranslations("admin.businesses");
  const checkAccess = useAdminAccessCheck();
  const [detail, setDetail] = useState<BusinessDetail | null>(null);
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState<BusinessStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [allHistory, setAllHistory] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    try {
      setDetail(await apiFetch<BusinessDetail>(`/api/v1/admin/businesses/${businessId}`));
      setState({ kind: "ready" });
    } catch (caught) {
      setState({ kind: problemOf(caught)?.code === "not_found" ? "missing" : "error" });
      await checkAccess(caught);
    }
  }, [businessId, checkAccess]);

  useEffect(() => {
    void load();
  }, [load]);

  function changed(next: BusinessDetail, message?: string) {
    setDetail(next);
    setNotice(message ?? null);
  }

  /** After an offer or access change, whose answer is not the business: read it again. */
  async function reloaded(message: string) {
    await load();
    setNotice(message);
  }

  async function conflict() {
    setEditing(false);
    setChanging(null);
    await load();
    setNotice(t("conflict"));
    heading.current?.focus();
  }

  const listHref = `/${locale}/admin/businesses`;
  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {t("loading")}
      </p>
    );
  }
  if (state.kind !== "ready" || !detail) {
    return (
      <div className="card">
        <p>{state.kind === "missing" ? t("notFound") : t("loadFailed")}</p>
        <BackLink href={listHref} label={t("backToList")} />
      </div>
    );
  }

  const localeTag = locale === "en" ? "en-US" : "es-CR";
  const date = (value: string, year = false) =>
    new Intl.DateTimeFormat(localeTag, {
      day: "numeric",
      month: "short",
      year: year ? "numeric" : undefined,
      timeZone: "UTC",
    })
      .format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
      .replace(".", "");
  const day = (iso: string) =>
    new Intl.DateTimeFormat(localeTag, {
      day: "numeric",
      month: "short",
      timeZone: "America/Costa_Rica",
    })
      .format(new Date(iso))
      .replace(".", "");
  const meta = [
    t(`form.categories.${detail.category}`),
    detail.zone?.name ?? t("form.noZone"),
    detail.contractSignedOn ? t("contractOn", { date: date(detail.contractSignedOn, true) }) : null,
  ].filter(Boolean);
  const links = (["instagram", "tiktok", "website"] as const).flatMap((kind) => {
    const url = detail.links[kind];
    return url ? [{ kind, url }] : [];
  });
  const linkParts = new Intl.ListFormat(localeTag, { type: "conjunction" }).formatToParts(
    links.map(({ kind }) => kind),
  );
  const listState = listStateOf(detail);
  const missing = missingLabels(detail.missing);
  const cover = detail.photos.find((photo) => photo.url)?.url ?? null;
  const monthName = formatMonthName(locale, detail.sales.month);
  const capital = (text: string) => `${text.charAt(0).toLocaleUpperCase(locale)}${text.slice(1)}`;
  const last = detail.lastStatement;
  const history = allHistory ? detail.history : detail.history.slice(0, HISTORY_SHOWN);
  const asks =
    [
      detail.booking.asksTime ? t("asks.time") : null,
      detail.booking.asksParty ? t("asks.party") : null,
    ]
      .filter(Boolean)
      .join(t("asks.and")) || t("asks.nothing");
  const openEditor = () => setEditing(true);

  return (
    <article className="business-detail" aria-labelledby="business-title">
      <BackLink href={listHref} label={t("backToList")} />
      <header className="business-detail-header">
        {cover ? (
          <img className="business-detail-photo" src={cover} alt="" />
        ) : (
          <span className="business-detail-photo business-thumb-empty" aria-hidden="true" />
        )}
        <div className="business-detail-heading">
          <div className="business-detail-name">
            <h1 id="business-title" ref={heading} tabIndex={-1}>
              {detail.name}
            </h1>
            <span className={statusBadgeClass(listState)}>{t(`states.${listState}`)}</span>
          </div>
          <p className="muted">{meta.join(" · ")}</p>
        </div>
        {editing ? null : (
          <div className="business-detail-actions">
            <button
              type="button"
              className="button button-secondary button-small"
              data-focus="business-edit"
              onClick={openEditor}
            >
              <Icon data={pencil} size={18} />
              {t("edit")}
            </button>
            {/* Spec 035 R1, R2: the status actions in «…»; «Sacar de la red» is red and last. */}
            <RowMenu
              label={t("moreActions", { name: detail.name })}
              items={[...statusActions(detail.status)]
                .sort((a, b) => Number(a === "out") - Number(b === "out"))
                .map((to) => ({
                  label: t(`actions.${to}`),
                  danger: to === "out",
                  onSelect: () => setChanging(to),
                }))}
            />
          </div>
        )}
      </header>
      {detail.statusReason && detail.status !== "active" ? (
        <p className="alert alert-info">
          {t(`reasonLabel.${detail.status}`)} {detail.statusReason}
        </p>
      ) : null}
      {listState === "incomplete" ? (
        <p className="alert alert-info">
          {t("missingLine", {
            items: new Intl.ListFormat(localeTag, { type: "conjunction" }).format(
              missing.map((item) => t(`missingItems.${item}`)),
            ),
          })}
        </p>
      ) : null}
      <p role="status" className={notice ? "alert alert-success" : "visually-hidden"}>
        {notice}
      </p>
      {changing ? (
        <StatusDialog
          detail={detail}
          to={changing}
          onDone={(next) => {
            setChanging(null);
            changed(next, t(`changed.${next.status}`));
            // After the modal closes: the page behind it is inert while it is open.
            requestAnimationFrame(() => heading.current?.focus());
          }}
          onCancel={() => setChanging(null)}
          onConflict={() => void conflict()}
        />
      ) : null}

      {editing ? (
        <BusinessForm
          locale={locale}
          mapsKey={mapsKey}
          nonce={nonce}
          detail={detail}
          focusOnOpen
          onSaved={(saved) => {
            setEditing(false);
            changed(saved, t("saved"));
            heading.current?.focus();
          }}
          onCancel={() => {
            setEditing(false);
            focusSoon("business-edit");
          }}
          onConflict={() => void conflict()}
        />
      ) : (
        <div className="home-columns business-columns">
          <div className="business-column">
            <OfferCard
              locale={locale}
              detail={detail}
              onSaved={(message) => void reloaded(message)}
              onConflict={() => void conflict()}
            />
            <PhotoManager
              detail={detail}
              onChange={(next) => changed(next)}
              onConflict={() => void conflict()}
            />
            <section className="card screen-card" aria-labelledby="business-data-title">
              <div className="screen-card-head">
                <h2 id="business-data-title">{t("sections.data")}</h2>
                <button type="button" className="button button-link" onClick={openEditor}>
                  {t("edit")}
                </button>
              </div>
              <ul className="home-rows business-facts">
                <Fact
                  icon={pin}
                  title={detail.addressText ?? t("noAddress")}
                  detail={detail.pin ? t("pinSet") : t("noPin")}
                />
                <Fact icon={clock} title={hoursLine(detail.hours, locale, t)} />
                <Fact
                  icon={link}
                  title={
                    links.length === 0
                      ? t("noLinks")
                      : linkParts.map((part, index) => {
                          if (part.type !== "element") return part.value;
                          const found = links.find(({ kind }) => kind === part.value)!;
                          return (
                            <a
                              key={`${part.value}-${index}`}
                              href={found.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t(`form.link.${found.kind}`)}
                              <span className="visually-hidden"> {t("opensNewTab")}</span>
                            </a>
                          );
                        })
                  }
                  detail={links.length === 0 ? null : t("linksShown")}
                />
                <Fact
                  icon={chat}
                  title={
                    detail.booking.enabled && detail.booking.whatsapp
                      ? t("bookingOn", { phone: formatPhone(detail.booking.whatsapp) })
                      : t("bookingOff")
                  }
                  detail={
                    detail.booking.enabled && detail.booking.whatsapp ? (
                      <>
                        {t("bookingAsks", { asks })}
                        <span className="business-fact-line" data-bookings-without-purchase>
                          {t("bookingsWithoutPurchase", {
                            count: detail.booking.confirmedWithoutPurchaseThisMonth,
                          })}
                        </span>
                      </>
                    ) : (
                      t("bookingOffDetail")
                    )
                  }
                />
              </ul>
            </section>
          </div>

          <div className="business-column">
            <section className="card screen-card" aria-labelledby="business-month-title">
              <div className="screen-card-head">
                <h2 id="business-month-title">{capital(monthName)}</h2>
                <Link
                  href={auditHref(locale, "all", {
                    businessId: detail.id,
                    month: detail.sales.month,
                  })}
                >
                  {t("month.purchasesLink")}
                </Link>
              </div>
              <div className="business-month">
                <p>
                  <strong className="business-month-number">
                    {formatColones(locale, detail.sales.salesCrc)}
                  </strong>
                  <span className="muted">
                    {t("month.purchases", { count: detail.sales.purchases })}
                  </span>
                </p>
                <p className="business-month-end">
                  <strong className="business-month-number">
                    {formatColones(locale, detail.sales.commissionCrc)}
                  </strong>
                  <span className="muted">{t("month.commission")}</span>
                </p>
              </div>
              {last ? (
                <p className="business-month-last">
                  {t("month.last", {
                    month: capital(formatMonthName(locale, last.month)),
                    total: formatColones(locale, last.totalCrc),
                    state:
                      last.status === "paid" && last.paidOn
                        ? t("month.paidOn", { date: date(last.paidOn) })
                        : t(`month.statement.${last.status}`),
                  })}
                </p>
              ) : null}
            </section>

            <AccessList detail={detail} onChanged={(message) => void reloaded(message)} />

            <section className="card screen-card" aria-labelledby="business-history-title">
              <div className="screen-card-head">
                <h2 id="business-history-title">{t("sections.history")}</h2>
                {detail.history.length > HISTORY_SHOWN ? (
                  <button
                    type="button"
                    className="button button-link"
                    aria-expanded={allHistory}
                    aria-controls="business-history"
                    onClick={() => setAllHistory((current) => !current)}
                  >
                    {allHistory ? t("history.fewer") : t("history.all")}
                  </button>
                ) : null}
              </div>
              {/* Spec 039 review: a business nobody has changed yet says so. */}
              {history.length === 0 ? (
                <p className="muted">{t("history.empty")}</p>
              ) : (
                <ol className="history-list business-history" id="business-history">
                  {history.map((entry, index) => (
                    <li key={`${entry.at}-${index}`}>
                      <span>
                        {entry.status
                          ? t(`history.status.${entry.status}`)
                          : t.has(`history.actions.${entry.action}`)
                            ? t(`history.actions.${entry.action}`)
                            : entry.action}
                        {entry.reason ? `: ${entry.reason}` : null}
                      </span>
                      <span className="muted">
                        {entry.staffName ?? t("history.someone")} · {day(entry.at)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      )}
    </article>
  );
}
