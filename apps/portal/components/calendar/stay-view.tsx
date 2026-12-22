"use client";

import Link from "next/link";
import { BackLink } from "../shell/back-link";
import { PageHeader } from "../shell/page-header";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { StayOverview } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { BenefitCodeBlock } from "./benefit-code-block";
import { GuestForm } from "./guest-form";
import { LoadingSkeleton } from "../loading-skeleton";
import { formatMoney } from "@/lib/provider/format";

/** Extras request pills by meaning (UI plan §5.3): waiting, approved, or closed. */
const REQUEST_BADGE: Record<StayOverview["requests"][number]["status"], string> = {
  waiting: "badge badge-waiting",
  confirmed: "badge badge-success",
  declined: "badge badge-neutral",
  cancelled: "badge badge-neutral",
  host_cancelled: "badge badge-neutral",
  expired: "badge badge-neutral",
};

function day(locale: string, date: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

/**
 * One stay (feature 018 US2, US3): dates and source, the guest, the stay link's state, and its
 * add-on requests with their approved totals. Owners and admins edit the guest and reach the
 * Share screen; members who answer requests may approve a waiting one here. The stage's public
 * example stay (spec 039) is marked, and its guest can't be edited: only its link changes, on Share.
 */
export function StayView({ locale, stayId }: { locale: string; stayId: string }) {
  const t = useTranslations("stayView");
  // UI plan §5.3 (V1-04): an extra's status reads as on Extras (H10): Pendiente, Aprobado, Rechazado.
  const extras = useTranslations("requests");
  const c = useTranslations("calendar");
  const stays = useTranslations("properties.stays");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const [view, setView] = useState<StayOverview | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const api = workspace?.api;

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!api) return;
      try {
        setView(await api.get<StayOverview>(`/stays/${stayId}?lang=${locale}`, signal));
      } catch {
        if (!signal?.aborted) setMissing(true);
      }
    },
    [api, stayId, locale],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function confirm(requestId: string) {
    if (!api) return;
    setNotice(null);
    try {
      await api.post(`/service-requests/${requestId}/confirm?lang=${locale}`);
      await load();
    } catch (caught) {
      setNotice({ kind: "error", text: errors(problemOf(caught)?.code ?? "internal_error") });
    }
  }

  async function copyReference(reference: string) {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const back = <BackLink href={`/${locale}/calendar`} label={t("back")} />;
  if (missing) {
    return (
      <>
        {back}
        <p className="alert alert-error" role="alert">
          {t("notFound")}
        </p>
      </>
    );
  }
  if (!view) return <LoadingSkeleton label={t("loading")} />;
  const { stay, property } = view;
  const guestLabel = stay.guestName ?? t("noGuest");
  const canEdit = view.canManage && !stay.publicExample;

  return (
    <>
      <PageHeader
        back={{ href: `/${locale}/calendar`, label: t("back") }}
        title={
          <>
            {stay.guestName ?? property.name}
            {stay.guestName ? <span className="muted"> · {property.name}</span> : null}
          </>
        }
      />
      {notice ? (
        <p
          className={`alert alert-${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      ) : null}
      <div className="stay-view">
        <section className="card" aria-labelledby="stay-dates">
          <h2 id="stay-dates">{t("dates")}</h2>
          <p>
            {t("checkIn", { date: day(locale, stay.checkInDate), time: stay.checkInTime ?? "—" })}
          </p>
          <p>
            {t("checkout", {
              date: day(locale, stay.checkoutDate),
              time: stay.checkoutTime ?? "—",
            })}
          </p>
          <p className="muted">
            {t(`sources.${stay.source}`, { channel: stay.channel })}
            {stay.mayBeBlock ? ` · ${c("mayBeBlock")}` : ""}
            {stay.status === "cancelled" ? ` · ${c("cancelled")}` : ""}
            {stay.overlaps ? ` · ${stays("overlaps")}` : ""}
          </p>
          {stay.bookingReference ? (
            <p>
              {t("reference")}: <code>{stay.bookingReference}</code>{" "}
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => void copyReference(stay.bookingReference!)}
              >
                {copied ? t("copied") : t("copy")}
              </button>
            </p>
          ) : null}
        </section>

        <section className="card" aria-labelledby="stay-guest">
          <h2 id="stay-guest">{t("guest")}</h2>
          {editing ? (
            <GuestForm
              stayId={stay.id}
              name={stay.guestName}
              count={stay.guestCount}
              submitLabel={t("save")}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                setNotice({ kind: "success", text: t("saved") });
                void load();
              }}
            />
          ) : (
            <>
              <p>
                <strong>{guestLabel}</strong>
                {stay.guestCount !== null ? ` · ${stay.guestCount}` : ""}
              </p>
              {stay.guestNameRemoved ? <p className="muted">{t("nameRemoved")}</p> : null}
              {stay.guestDetails.source === "host" && stay.guestDetails.setAt ? (
                <p className="muted">
                  {t("detailsBy", {
                    name: stay.guestDetails.setBy ?? "—",
                    date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                      new Date(stay.guestDetails.setAt),
                    ),
                  })}
                </p>
              ) : null}
              {canEdit ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setEditing(true)}
                >
                  {t("edit")}
                </button>
              ) : null}
            </>
          )}
        </section>

        <section className="card" aria-labelledby="stay-link">
          <h2 id="stay-link">{t("link")}</h2>
          <p>
            <span className="badge">{t(`linkStatus.${view.link.status}`)}</span>
            {stay.publicExample ? (
              <>
                {" "}
                <span className="badge">{t("publicExample")}</span>
              </>
            ) : null}
          </p>
          {stay.publicExample ? <p>{t("publicExampleHelp")}</p> : null}
          <p className="muted">
            {t("devices", { count: view.link.devices })} ·{" "}
            {t("valuesShown", { count: view.link.valuesShown })}
          </p>
          {view.canManage ? (
            <p>
              <Link className="link-row" href={`/${locale}/properties/${property.id}/share`}>
                {t("share")}
              </Link>
            </p>
          ) : null}
        </section>

        <BenefitCodeBlock
          locale={locale}
          stayId={stay.id}
          propertyId={property.id}
          checkoutDate={stay.checkoutDate}
          code={view.benefitCode}
          formatDay={(date) => day(locale, date)}
          onChange={(benefitCode) => setView({ ...view, benefitCode })}
        />

        <section className="card stay-services" aria-labelledby="stay-services">
          <h2 id="stay-services">{t("services")}</h2>
          {view.requests.length === 0 ? (
            <p className="muted">{t("noServices")}</p>
          ) : (
            <>
              <ul className="stay-list">
                {view.requests.map((request) => (
                  <li key={request.id}>
                    <strong>
                      {request.name} × {request.quantity}
                    </strong>{" "}
                    · {formatMoney(locale, request.price * request.quantity, request.currency)}
                    {request.requestedDate ? ` · ${day(locale, request.requestedDate)}` : ""}
                    {request.requestedTime ? ` ${request.requestedTime.slice(0, 5)}` : ""}{" "}
                    <span className={REQUEST_BADGE[request.status]}>
                      {extras(`status.${request.status}`)}
                    </span>
                    {request.status === "waiting" ? (
                      <span className="actions">
                        <button
                          type="button"
                          className="button button-small"
                          onClick={() => void confirm(request.id)}
                        >
                          {t("confirm")}
                        </button>
                        <Link href={`/${locale}/requests`}>{t("openRequests")}</Link>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {view.totals.map((total) => (
                <p key={total.currency}>
                  {t("totals", {
                    confirmed: formatMoney(locale, total.confirmed, total.currency),
                  })}
                </p>
              ))}
            </>
          )}
        </section>
      </div>
    </>
  );
}
