"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { copy, Icon } from "@guidesk/ui";
import type { StayLinkCopy, StayOverview } from "@guidesk/contracts";
import { dayCount, stayPhase, todayIn, type StayPhase } from "@guidesk/domain";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { formatMoney } from "@/lib/provider/format";
import { formatMoment } from "@/lib/plan";
import { BackLink } from "../shell/back-link";
import { LoadingSkeleton } from "../loading-skeleton";
import { CopyButton } from "../share/copy-button";
import { CopiedStayLink, stayLinkError, useStayLinkCopy } from "../share/stay-link-copy";
import { StayMessage } from "../share/stay-message";
import { BenefitCodeBlock } from "./benefit-code-block";
import { channelName } from "./calendar-legend";
import { GuestForm } from "./guest-form";

type Request = StayOverview["requests"][number];

/** Extras request pills by meaning (UI plan §5.3): waiting, approved, or closed. */
const REQUEST_BADGE: Record<Request["status"], string> = {
  waiting: "badge badge-waiting",
  confirmed: "badge badge-success",
  declined: "badge badge-neutral",
  cancelled: "badge badge-neutral",
  host_cancelled: "badge badge-neutral",
  expired: "badge badge-neutral",
};

/** The status pill's look: green while the guest is there, grey before and after (spec 044 FR-A01). */
const PHASE_BADGE: Record<StayPhase["kind"], string> = {
  arrives: "badge badge-neutral",
  arrivesToday: "badge badge-success",
  inHouse: "badge badge-success",
  leavesToday: "badge badge-success",
  ended: "badge badge-neutral",
  cancelled: "badge badge-danger",
};

/** «lun, 21 dic», with the year only when it isn't this year's. */
function shortDay(locale: string, date: string, thisYear: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.slice(0, 4) === thisYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

/** «sábado 30 de enero» (as drawn, no comma after the weekday in Spanish), for the code's last day. */
function longDay(locale: string, date: string): string {
  const text = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
  return locale === "es" ? text.replace(", ", " ") : text;
}

/** «12 de enero» or «13 dic». */
function plainDay(locale: string, date: string, month: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month, timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/**
 * One stay (feature 018 US2, US3; spec 044 Part A, drawings 1-computadora and 2-celular): the guest
 * and where the stay stands, the dates with the booking code, the extras with «Aprobar», the guest
 * guide's link (copy and message, as on Compartir) and the Benefits code. From 64rem two columns;
 * on a phone the pending extras come before the guide, and extras with nothing to approve last.
 * Owners and admins edit the guest and share the link; members who answer requests approve here.
 * The stage's public example stay (spec 039) is marked, and its guest can't be edited.
 */
export function StayView({ locale, stayId }: { locale: string; stayId: string }) {
  const t = useTranslations("stayView");
  const c = useTranslations("calendar");
  const stays = useTranslations("properties.stays");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const [view, setView] = useState<StayOverview | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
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
  const canEdit = view.canManage && !stay.publicExample;
  const today = todayIn(property.timeZone ?? "UTC");
  const thisYear = today.slice(0, 4);
  const phase = stayPhase(stay, today);
  const channel = channelName(c, stay.channel);
  const title =
    stay.guestName ??
    (stay.channel === "Direct" ? t("bookingDirect") : t("bookingOf", { channel: stay.channel }));
  const meta = [
    property.name,
    stay.guestCount !== null ? c("guests", { count: stay.guestCount }) : null,
    stay.guestName ? channel : null,
  ].filter(Boolean);
  const notes = [
    stay.mayBeBlock ? c("mayBeBlock") : null,
    stay.overlaps ? stays("overlaps") : null,
    stay.guestNameRemoved ? t("nameRemoved") : null,
    stay.guestDetails.source === "host" && stay.guestDetails.setAt
      ? t("detailsBy", {
          name: stay.guestDetails.setBy ?? "—",
          date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
            new Date(stay.guestDetails.setAt),
          ),
        })
      : null,
  ].filter((note): note is string => note !== null);
  const pending = view.requests.filter((request) => request.status === "waiting").length;

  return (
    <>
      <header className="page-header stay-head">
        {back}
        <h1 className="stay-head-title">{title}</h1>
        <span className={`${PHASE_BADGE[phase.kind]} stay-head-phase`}>
          {phaseText(t, locale, phase)}
        </span>
        <p className="stay-head-meta">{meta.join(" · ")}</p>
        {canEdit && !editing ? (
          <button
            type="button"
            className="stay-head-edit button button-secondary"
            onClick={() => setEditing(true)}
          >
            {stay.guestName ? (
              <>
                <span className="stay-head-edit-long">{t("edit")}</span>
                <span className="stay-head-edit-short">{t("editShort")}</span>
              </>
            ) : (
              t("addName")
            )}
          </button>
        ) : null}
        {notes.length > 0 ? (
          <ul className="stay-head-notes muted">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
      </header>
      {notice ? (
        <p
          className={`alert alert-${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      ) : null}
      {editing ? (
        <section className="card stay-guest-edit" aria-labelledby="stay-guest">
          <h2 id="stay-guest">{t("guest")}</h2>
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
        </section>
      ) : null}
      <div className="stay-view">
        <div className="stay-main">
          <section className="card stay-dates" aria-labelledby="stay-dates">
            <h2 id="stay-dates" className="visually-hidden">
              {t("dates")}
            </h2>
            <div className="stay-dates-row">
              <p className="stay-date">
                <span className="stay-date-label">{t("arrival")}</span>
                <strong className="stay-date-day">
                  {shortDay(locale, stay.checkInDate, thisYear)}
                </strong>
                <span className="stay-date-time">{stay.checkInTime ?? "—"}</span>
              </p>
              <p className="stay-nights">
                {t("nights", { count: dayCount(stay.checkInDate, stay.checkoutDate) })}
              </p>
              <p className="stay-date stay-date-end">
                <span className="stay-date-label">{t("departure")}</span>
                <strong className="stay-date-day">
                  {shortDay(locale, stay.checkoutDate, thisYear)}
                </strong>
                <span className="stay-date-time">{stay.checkoutTime ?? "—"}</span>
              </p>
            </div>
            {stay.bookingReference ? (
              <div className="stay-reference">
                <p>
                  <span className="stay-date-label">{t("reference")}</span>
                  <strong translate="no">{stay.bookingReference}</strong>
                </p>
                <CopyButton
                  text={stay.bookingReference}
                  label={t("copy")}
                  copiedLabel={t("copied")}
                />
              </div>
            ) : null}
          </section>
          <StayExtras
            locale={locale}
            requests={view.requests}
            totals={view.totals}
            pending={pending}
            ended={phase.kind === "ended" || phase.kind === "cancelled"}
            thisYear={thisYear}
            onConfirm={(id) => void confirm(id)}
          />
        </div>
        <div className="stay-side">
          <StayGuideCard locale={locale} view={view} />
          <BenefitCodeBlock
            locale={locale}
            propertyId={property.id}
            code={view.benefitCode}
            formatDay={(date) => longDay(locale, date)}
          />
        </div>
      </div>
    </>
  );
}

function phaseText(
  t: ReturnType<typeof useTranslations>,
  locale: string,
  phase: StayPhase,
): string {
  switch (phase.kind) {
    case "arrives":
      return t("phase.arrives", { count: phase.days });
    case "inHouse":
      return t("phase.inHouse", { count: phase.days });
    case "ended":
      return t("phase.ended", { date: plainDay(locale, phase.on, "short") });
    default:
      return t(`phase.${phase.kind}`);
  }
}

/** «Extras» (spec 044 FR-A04): pending first with «Aprobar», the approved total, or one quiet line. */
function StayExtras({
  locale,
  requests,
  totals,
  pending,
  ended,
  thisYear,
  onConfirm,
}: {
  locale: string;
  requests: Request[];
  totals: StayOverview["totals"];
  pending: number;
  ended: boolean;
  thisYear: string;
  onConfirm: (requestId: string) => void;
}) {
  const t = useTranslations("stayView");
  // UI plan §5.3 (V1-04): an extra's status reads as on Extras (H10): Pendiente, Aprobado, Rechazado.
  const extras = useTranslations("requests");
  const ordered = [...requests].sort(
    (a, b) => Number(b.status === "waiting") - Number(a.status === "waiting"),
  );
  // One filled button in view (spec 035 R13): the first «Aprobar» is filled, the others outlined.
  const firstWaiting = ordered.find((request) => request.status === "waiting")?.id;
  return (
    <section
      className={pending > 0 ? "card stay-extras" : "card stay-extras stay-extras-quiet"}
      aria-labelledby="stay-extras"
    >
      <div className="stay-card-head">
        <h2 id="stay-extras">{t("extras")}</h2>
        {pending > 0 ? (
          <span className="badge badge-waiting">{t("pending", { count: pending })}</span>
        ) : null}
      </div>
      {requests.length === 0 ? (
        <p className="stay-card-body">{ended ? t("noExtrasEnded") : t("noExtras")}</p>
      ) : (
        <>
          <ul className="stay-extras-list">
            {ordered.map((request) => (
              <li key={request.id}>
                <p className="stay-extra-what">
                  <strong>{request.name}</strong>
                  <span className="stay-extra-when">
                    {[
                      request.requestedDate
                        ? shortDay(locale, request.requestedDate, thisYear) +
                          (request.requestedTime ? ` ${request.requestedTime.slice(0, 5)}` : "")
                        : null,
                      t("units", { count: request.quantity }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </p>
                <strong className="stay-extra-price">
                  {formatMoney(locale, request.price * request.quantity, request.currency)}
                </strong>
                {request.status === "waiting" ? (
                  <p className="stay-extra-actions">
                    <button
                      type="button"
                      className={
                        request.id === firstWaiting
                          ? "button button-primary"
                          : "button button-secondary"
                      }
                      onClick={() => onConfirm(request.id)}
                    >
                      {t("confirm")}
                    </button>
                    <Link href={`/${locale}/extras`}>{t("openExtras")}</Link>
                  </p>
                ) : (
                  <span className={`${REQUEST_BADGE[request.status]} stay-extra-status`}>
                    {extras(`status.${request.status}`)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {totals.map((total) => (
            <p key={total.currency} className="stay-extras-total">
              {t("totals", { confirmed: formatMoney(locale, total.confirmed, total.currency) })}
            </p>
          ))}
        </>
      )}
    </section>
  );
}

/** Where the guest's guide link stands, first match wins (spec 044 FR-A06). */
export type GuideCardState =
  | { kind: "cancelled" }
  | { kind: "revoked" }
  | { kind: "closed"; benefitsUntil: string | null }
  | { kind: "unpublished" }
  | { kind: "deviceLimit" }
  | { kind: "opened"; at: string }
  | { kind: "ready" }
  | { kind: "unopened" };

export function guideCardState(
  view: Pick<StayOverview, "stay" | "link" | "guide">,
): GuideCardState {
  const { stay, link, guide } = view;
  if (stay.status === "cancelled") return { kind: "cancelled" };
  if (link.status === "revoked") return { kind: "revoked" };
  if (guide.windowClosed) return { kind: "closed", benefitsUntil: guide.benefitsUntil };
  if (!guide.published) return { kind: "unpublished" };
  if (link.status === "device_limit") return { kind: "deviceLimit" };
  const opened = guide.openedAt ?? (link.devices > 0 ? link.firstOpenedAt : null);
  if (opened) return { kind: "opened", at: opened };
  return guide.opensWithReservation ? { kind: "ready" } : { kind: "unopened" };
}

/**
 * The line under «La abrió el …»: the devices on the current link and how often the codes were
 * shown. The date outlives a replaced link, its devices don't, so 0 devices leaves out «Sin abrir»
 * rather than contradict the title (spec 045 FR-A01).
 */
export function openedLine(
  link: Pick<StayOverview["link"], "devices" | "valuesShown">,
): { key: "devices" | "valuesShown"; count: number }[] {
  return [
    ...(link.devices > 0 ? [{ key: "devices" as const, count: link.devices }] : []),
    { key: "valuesShown", count: link.valuesShown },
  ];
}

interface GuideCardText {
  title: string;
  badge?: boolean;
  body: string | null;
  /** «Copiar enlace» and «Mensaje» still make sense. */
  open: boolean;
  to?: "share" | "guide";
}

function guideCardText(
  t: ReturnType<typeof useTranslations>,
  locale: string,
  timeZone: string,
  link: StayOverview["link"],
  card: GuideCardState,
): GuideCardText {
  switch (card.kind) {
    case "cancelled":
      return { title: t("guide.closed"), body: t("guide.cancelled"), open: false };
    case "revoked":
      return { title: t("guide.revoked"), body: t("guide.revokedBody"), open: false, to: "share" };
    case "closed":
      return {
        title: t("guide.closed"),
        body: card.benefitsUntil
          ? t("guide.closedBenefits", { date: plainDay(locale, card.benefitsUntil) })
          : t("guide.closedAll"),
        open: false,
      };
    case "unpublished":
      return {
        title: t("guide.unpublished"),
        body: t("guide.unpublishedBody"),
        open: false,
        to: "guide",
      };
    case "deviceLimit":
      return {
        title: t("guide.deviceLimit"),
        body: t("guide.deviceLimitBody"),
        open: false,
        to: "share",
      };
    case "opened":
      return {
        title: t("guide.opened", {
          date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone }).format(
            new Date(card.at),
          ),
        }),
        body: openedLine(link)
          .map((part) => t(part.key, { count: part.count }))
          .join(" · "),
        open: true,
      };
    case "ready":
      return { title: t("guide.ready"), badge: true, body: t("guide.readyBody"), open: true };
    case "unopened":
      return { title: t("guide.unopened"), body: t("guide.unopenedBody"), open: true };
  }
}

/**
 * «Guía del huésped» (spec 044 FR-A06): where the guest's link stands in plain words, with «Copiar
 * enlace» and «Mensaje» as on Compartir (the same routes, sign-in step and message). Replacing or
 * turning off the link stays on Compartir. Once the stay window closes: «Cerrada», and until when
 * the link still opens Benefits, with no buttons.
 */
function StayGuideCard({ locale, view }: { locale: string; view: StayOverview }) {
  const t = useTranslations("stayView");
  const share = useTranslations("share");
  const errors = useTranslations("errors");
  const { stay, property, link, guide } = view;
  const { copyLink, dialog } = useStayLinkCopy(property.id);
  const [copied, setCopied] = useState<StayLinkCopy | null>(null);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messageId = `stay-message-${stay.id}`;
  const shareHref = `/${locale}/properties/${property.id}/share`;

  async function copyNow() {
    setError(null);
    try {
      const result = await copyLink(stay.id);
      if (result) setCopied(result);
    } catch (cause) {
      setError(errors(stayLinkError(cause)));
    }
  }

  const card = guideCardState(view);
  const state = guideCardText(t, locale, property.timeZone ?? "UTC", link, card);
  const buttons = state.open && view.canManage;

  return (
    <section className="card stay-guide" aria-labelledby="stay-guide">
      <h2 id="stay-guide">{t("guide.title")}</h2>
      {state.badge ? (
        <p className="stay-guide-state">
          <span className="badge badge-success">{state.title}</span>
        </p>
      ) : (
        <h3 className="stay-guide-state">{state.title}</h3>
      )}
      {state.body ? <p className="stay-card-body">{state.body}</p> : null}
      {stay.publicExample ? (
        <p className="muted">
          <span className="badge">{t("publicExample")}</span> {t("publicExampleHelp")}
        </p>
      ) : null}
      {link.lockedUntil && !guide.windowClosed ? (
        <p className="alert alert-info">
          {share("stays.locked", { time: formatMoment(locale, link.lockedUntil) })}
        </p>
      ) : null}
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      {buttons ? (
        <p className="stay-guide-actions">
          <button type="button" className="button button-tint" onClick={() => void copyNow()}>
            <Icon data={copy} />
            {copied ? t("guide.copied") : t("guide.copy")}
          </button>
          <button
            type="button"
            id={`${messageId}-open`}
            className="button button-secondary"
            aria-expanded={writing}
            aria-controls={writing ? messageId : undefined}
            onClick={() => setWriting(!writing)}
          >
            {t("guide.message")}
          </button>
        </p>
      ) : null}
      {state.to && view.canManage ? (
        <p>
          <Link
            className="link-row"
            href={state.to === "share" ? shareHref : `/${locale}/properties/${property.id}/guide`}
          >
            {state.to === "share" ? t("guide.toShare") : t("guide.toGuide")}
          </Link>
        </p>
      ) : null}
      {copied && buttons ? <CopiedStayLink link={copied} /> : null}
      {writing && buttons ? (
        <StayMessage
          id={messageId}
          locale={locale}
          propertyId={property.id}
          stayId={stay.id}
          onClose={() => {
            setWriting(false);
            document.getElementById(`${messageId}-open`)?.focus();
          }}
        />
      ) : null}
      {dialog}
    </section>
  );
}
