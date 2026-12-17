"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { BusinessDetail } from "@guidesk/contracts";
import { formatPhone, groupHours, WEEKDAYS } from "@guidesk/domain";
import { wholeTimes } from "@guidesk/domain/time-text";
import { apiFetch } from "@/lib/api";
import {
  closesNextDay,
  missingLabels,
  statusActions,
  statusBadgeClass,
  type BusinessStatus,
} from "@/lib/admin/businesses";
import { focusSoon } from "@/lib/admin/focus";
import { problemOf } from "@/lib/properties-api";
import { useAdminAccessCheck } from "./admin-actions";
import { useBusinesses } from "./businesses-shell";
import { DemoBadge } from "./demo";
import { AccessList } from "./access-list";
import { OfferCard } from "./offer-editor";
import { PhotoManager } from "./photo-manager";
import { StatusDialog } from "./status-dialog";
import { BackLink } from "../shell/back-link";

/** Loaded on «Editar»: the address fields, pin picker and hours stay out of the first load. */
const BusinessForm = dynamic(() => import("./business-form").then((m) => m.BusinessForm), {
  ssr: false,
});

type LoadState = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready" };

/**
 * The week on one line, matching days grouped (V1 FD 35): «Lun–Vie 08:00–17:00 · Sáb 09:00–13:00 ·
 * Dom cerrado».
 */
function hoursLine(
  hours: BusinessDetail["hours"],
  locale: string,
  t: ReturnType<typeof useTranslations<"admin.businesses">>,
): string {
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

/**
 * A business in «Comercios y ofertas» (spec 027 US2, screen A2): its status and the reason, what
 * is missing, the status actions, then the offer and who enters its panel (V1 FD 33, 34), the
 * address and pin, hours, links, photos and booking settings, and the latest admin records.
 * «Editar» opens the same form as «Nuevo comercio».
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
  const list = useBusinesses();
  const checkAccess = useAdminAccessCheck();
  const [detail, setDetail] = useState<BusinessDetail | null>(null);
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState<BusinessStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
    list?.reload();
  }

  /** After an offer or access change, whose answer is not the business: read it again. */
  async function reloaded(message: string) {
    await load();
    setNotice(message);
    list?.reload();
  }

  async function conflict() {
    setEditing(false);
    setChanging(null);
    await load();
    setNotice(t("conflict"));
    list?.reload();
    heading.current?.focus();
  }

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
        <BackLink href={`/${locale}/admin/businesses`} label={t("backToList")} />
      </div>
    );
  }

  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
      new Date(`${value}T00:00:00Z`),
    );
  const dateTime = (value: string) =>
    wholeTimes(
      new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "America/Costa_Rica",
      }).format(new Date(value)),
    );
  const meta = [
    t(`form.categories.${detail.category}`),
    detail.zone?.name ?? t("form.noZone"),
    detail.contractSignedOn ? t("contractOn", { date: date(detail.contractSignedOn) }) : null,
  ].filter(Boolean);
  const links = (["instagram", "tiktok", "website"] as const).flatMap((kind) => {
    const url = detail.links[kind];
    return url ? [{ kind, url }] : [];
  });
  const missing = missingLabels(detail.missing);

  return (
    <article className="business-detail" aria-labelledby="business-title">
      <BackLink
        href={`/${locale}/admin/businesses`}
        label={t("backToList")}
        className="list-detail-back"
      />
      <header className="business-detail-header">
        <h2 id="business-title" ref={heading} tabIndex={-1}>
          {detail.name}
        </h2>
        <span className={statusBadgeClass(detail.status)}>{t(`statuses.${detail.status}`)}</span>
        {detail.demo ? <DemoBadge /> : null}
      </header>
      <p className="muted">{meta.join(" · ")}</p>
      {detail.statusReason ? (
        <p className="alert alert-info">
          {t(`reasonLabel.${detail.status}`)} {detail.statusReason}
        </p>
      ) : null}
      {missing.length > 0 ? (
        <p>
          <span className="badge badge-waiting">{t("missing.title")}</span>{" "}
          {missing.map((item) => t(`missing.${item}`)).join(", ")}
        </p>
      ) : null}
      <p role="status" className={notice ? "alert alert-success" : "visually-hidden"}>
        {notice}
      </p>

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
        <>
          <div className="actions">
            <button
              type="button"
              className="button button-secondary"
              data-focus="business-edit"
              onClick={() => setEditing(true)}
            >
              {t("edit")}
            </button>
            {/* Spec 035 R1: «Sacar de la red» is red text and comes last; its dialog confirms. */}
            {[...statusActions(detail.status)]
              .sort((a, b) => Number(a === "out") - Number(b === "out"))
              .map((to) => (
                <button
                  key={to}
                  type="button"
                  className={
                    to === "out" ? "button button-danger-quiet" : "button button-secondary"
                  }
                  data-focus={`business-status-${to}`}
                  onClick={() => setChanging(to)}
                >
                  {t(`actions.${to}`)}
                </button>
              ))}
          </div>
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
              onCancel={() => {
                focusSoon(`business-status-${changing}`);
                setChanging(null);
              }}
              onConflict={() => void conflict()}
            />
          ) : null}

          <OfferCard
            locale={locale}
            detail={detail}
            onSaved={(message) => void reloaded(message)}
            onConflict={() => void conflict()}
          />

          <AccessList detail={detail} onChanged={(message) => void reloaded(message)} />

          <section className="card" aria-labelledby="business-address-title">
            <h3 id="business-address-title">{t("sections.address")}</h3>
            <p>{detail.addressText ?? t("noAddress")}</p>
            <p className="muted">
              {detail.pin
                ? t("pinAt", { latitude: detail.pin.latitude, longitude: detail.pin.longitude })
                : t("noPin")}
            </p>
          </section>

          <section className="card" aria-labelledby="business-hours-title">
            <h3 id="business-hours-title">{t("sections.hours")}</h3>
            <p>{hoursLine(detail.hours, locale, t)}</p>
          </section>

          <section className="card" aria-labelledby="business-links-title">
            <h3 id="business-links-title">{t("sections.links")}</h3>
            {links.length === 0 ? <p className="muted">{t("noLinks")}</p> : null}
            <ul className="link-list">
              {links.map(({ kind, url }) => (
                <li key={kind}>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {t(`form.link.${kind}`)}
                    <span className="visually-hidden"> {t("opensNewTab")}</span>
                    <span aria-hidden="true"> ↗</span>
                  </a>
                </li>
              ))}
            </ul>
            <PhotoManager
              detail={detail}
              onChange={(next) => changed(next)}
              onConflict={() => void conflict()}
            />
          </section>

          <section className="card" aria-labelledby="business-booking-title">
            <h3 id="business-booking-title">{t("sections.booking")}</h3>
            <p>
              {detail.booking.enabled && detail.booking.whatsapp
                ? t("bookingOn", {
                    phone: formatPhone(detail.booking.whatsapp),
                    asks:
                      [
                        detail.booking.asksTime ? t("asks.time") : null,
                        detail.booking.asksParty ? t("asks.party") : null,
                      ]
                        .filter(Boolean)
                        .join(t("asks.and")) || t("asks.nothing"),
                  })
                : t("bookingOff")}
            </p>
            <p data-bookings-without-purchase>
              {t("bookingsWithoutPurchase", {
                count: detail.booking.confirmedWithoutPurchaseThisMonth,
              })}
            </p>
          </section>

          <section className="card" aria-labelledby="business-history-title">
            <h3 id="business-history-title">{t("sections.history")}</h3>
            <ol className="history-list">
              {detail.history.map((entry, index) => (
                <li key={`${entry.at}-${index}`}>
                  <span className="muted">
                    {dateTime(entry.at)} · {entry.staffName ?? t("history.someone")}
                  </span>{" "}
                  {entry.status
                    ? t(`history.status.${entry.status}`)
                    : t.has(`history.actions.${entry.action}`)
                      ? t(`history.actions.${entry.action}`)
                      : entry.action}
                  {entry.reason ? `: ${entry.reason}` : null}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </article>
  );
}
