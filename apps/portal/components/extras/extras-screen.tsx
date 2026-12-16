"use client";

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type {
  MemberServiceRequest,
  PropertyList,
  ServiceRequestPage,
  ServiceRequestReason,
} from "@guidesk/contracts";
import { Illustration, noRequestsScene } from "@guidesk/ui";
import { ANSWER_REASONS, timeSince } from "@/lib/extras";
import { formatMoney } from "@/lib/provider/format";
import { formatDateTime, formatRange } from "@/lib/dates";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { PageHeader } from "../shell/page-header";
import { ChannelSettingsCard } from "./channel-settings-card";
import { ExtrasTabs } from "./extras-tabs";
import { RequestsMonthCard } from "./requests-month-card";

type Answering = { request: MemberServiceRequest; action: "decline" | "cancel" } | null;
type Action = "confirm" | "decline" | "cancel";
type ReasonBody = { reasonCode: ServiceRequestReason; reasonText?: string };

const BADGE: Record<MemberServiceRequest["status"], string> = {
  // FR-035: status colors by meaning; the text always names the status.
  waiting: "badge badge-waiting",
  confirmed: "badge badge-success",
  declined: "badge badge-neutral",
  cancelled: "badge badge-neutral",
  host_cancelled: "badge badge-neutral",
  expired: "badge badge-neutral",
};

/**
 * Extras › Pedidos (spec 032a US5, screen H10; FR-028 to FR-033): «Por aprobar (N)» oldest first
 * with «Aprobar» and «Rechazar» with a reason; «Ver aprobados y rechazados» newest first, where an
 * approved one can still be cancelled; side cards for how requests arrive and this month's
 * numbers, and the note that Guidesk takes nothing from extras. The first answer wins; a stale
 * answer reloads the lists (feature 008).
 */
export function ExtrasScreen({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const id = useId();
  const lang = locale === "en" ? "en" : "es";
  const [properties, setProperties] = useState<{ id: string; name: string }[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [waiting, setWaiting] = useState<ServiceRequestPage | null>(null);
  const [decided, setDecided] = useState<ServiceRequestPage | null>(null);
  const [showDecided, setShowDecided] = useState(false);
  const [answering, setAnswering] = useState<Answering>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const query = useCallback(
    (status: "waiting" | "decided", before?: string) => {
      const params = new URLSearchParams({ status, lang });
      if (propertyId) params.set("propertyId", propertyId);
      if (before) params.set("before", before);
      return `/service-requests?${params.toString()}`;
    },
    [lang, propertyId],
  );

  const load = useCallback(async () => {
    if (!workspace) return;
    const [nextWaiting, nextDecided] = await Promise.all([
      workspace.api.get<ServiceRequestPage>(query("waiting")),
      showDecided ? workspace.api.get<ServiceRequestPage>(query("decided")) : null,
    ]);
    setWaiting(nextWaiting);
    setDecided(nextDecided);
  }, [workspace, query, showDecided]);

  useEffect(() => {
    void load().catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [load, errors]);

  useEffect(() => {
    if (!workspace) return;
    workspace.api
      .get<PropertyList>("/properties?limit=100")
      .then((list) =>
        setProperties(
          list.items
            .filter((item) => item.status === "active")
            .map((item) => ({ id: item.id, name: item.name })),
        ),
      )
      .catch(() => undefined);
  }, [workspace]);

  if (!workspace || !waiting) return null;

  async function more(status: "waiting" | "decided") {
    const page = status === "waiting" ? waiting : decided;
    if (!workspace || !page?.next) return;
    const next = await workspace.api.get<ServiceRequestPage>(query(status, page.next));
    const merged = { ...next, items: [...page.items, ...next.items] };
    if (status === "waiting") setWaiting(merged);
    else setDecided(merged);
  }

  async function answer(request: MemberServiceRequest, action: Action, body?: ReasonBody) {
    if (!workspace) return;
    setBusy(true);
    setMessage(null);
    try {
      await workspace.api.post(`/service-requests/${request.id}/${action}?lang=${lang}`, body);
      setAnswering(null);
      await load();
      setMessage({
        kind: "success",
        text: t(
          action === "confirm" ? "confirmed" : action === "decline" ? "declined" : "cancelledDone",
        ),
      });
    } catch (cause) {
      const code = problemOf(cause)?.code;
      setAnswering(null);
      await load().catch(() => undefined);
      setMessage({
        kind: "error",
        text:
          code === "not_waiting"
            ? t("notWaiting")
            : code === "not_confirmed"
              ? t("notConfirmed")
              : code && errors.has(code)
                ? errors(code)
                : errors("internal_error"),
      });
    } finally {
      setBusy(false);
      setVersion((current) => current + 1);
    }
  }

  const row = (request: MemberServiceRequest) => (
    <RequestRow key={request.id} locale={locale} request={request}>
      {answering?.request.id === request.id ? (
        <ReasonForm
          action={answering.action}
          busy={busy}
          onSend={(body) => void answer(request, answering.action, body)}
          onBack={() => setAnswering(null)}
        />
      ) : request.status === "waiting" ? (
        <div className="actions">
          {/* Spec 035 R1: row actions are secondary, so a list of requests has no wall of green. */}
          <button
            type="button"
            className="button button-secondary button-small"
            disabled={busy}
            onClick={() => void answer(request, "confirm")}
          >
            {t("confirm")}
          </button>
          <button
            type="button"
            className="button button-secondary button-small"
            disabled={busy}
            onClick={() => setAnswering({ request, action: "decline" })}
          >
            {t("decline")}
          </button>
        </div>
      ) : request.status === "confirmed" ? (
        <div className="actions">
          <button
            type="button"
            className="button button-secondary button-small"
            disabled={busy}
            onClick={() => setAnswering({ request, action: "cancel" })}
          >
            {t("cancelConfirmed")}
          </button>
        </div>
      ) : null}
    </RequestRow>
  );

  return (
    <section aria-labelledby={`${id}-title`} className="requests">
      <PageHeader title={t("title")} titleId={`${id}-title`} help={t("intro")} />
      <ExtrasTabs locale={locale} current="requests" />
      <div className="extras-layout">
        <div className="extras-main">
          <div className="filter-controls">
            <div className="toolbar-field">
              <label htmlFor={`${id}-property`}>{t("filterProperty")}</label>
              <select
                id={`${id}-property`}
                value={propertyId}
                onChange={(event) => setPropertyId(event.target.value)}
              >
                <option value="">{t("allProperties")}</option>
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div role="status" aria-live="polite">
            {message && (
              <p
                className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`}
              >
                {message.text}
              </p>
            )}
          </div>

          <h2 id={`${id}-waiting`}>{t("pendingTitle", { count: waiting.waiting })}</h2>
          {waiting.items.length === 0 ? (
            <div className="empty-state">
              <Illustration data={noRequestsScene} width={160} />
              <p>{t("emptyWaiting")}</p>
            </div>
          ) : (
            <ul className="list-plain request-list" aria-labelledby={`${id}-waiting`}>
              {waiting.items.map(row)}
            </ul>
          )}
          {waiting.next && (
            <p>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void more("waiting")}
              >
                {t("more")}
              </button>
            </p>
          )}

          <p>
            <button
              type="button"
              className="button-link"
              aria-expanded={showDecided}
              onClick={() => setShowDecided((open) => !open)}
            >
              {t(showDecided ? "decidedHide" : "decidedOpen")}
            </button>
          </p>
          {showDecided && decided ? (
            <>
              <h2 id={`${id}-decided`}>{t("decidedTitle")}</h2>
              {decided.items.length === 0 ? (
                <p className="muted">{t("emptyDecided")}</p>
              ) : (
                <ul className="list-plain request-list" aria-labelledby={`${id}-decided`}>
                  {decided.items.map(row)}
                </ul>
              )}
              {decided.next && (
                <p>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => void more("decided")}
                  >
                    {t("more")}
                  </button>
                </p>
              )}
            </>
          ) : null}
        </div>
        <aside className="extras-aside" aria-label={t("asideLabel")}>
          <ChannelSettingsCard locale={locale} workspace={workspace} />
          <RequestsMonthCard locale={locale} workspace={workspace} version={version} />
          <p className="card muted">{t("noCommission")}</p>
        </aside>
      </div>
    </section>
  );
}

/** One request: what, for which house and stay, when it arrived, and the guest's note (FR-029). */
export function RequestRow({
  locale,
  request,
  now,
  children,
}: {
  locale: string;
  request: MemberServiceRequest;
  /** For tests; the list uses the current time. */
  now?: number;
  children?: ReactNode;
}) {
  const t = useTranslations("requests");
  const lang = locale === "en" ? "en" : "es";
  const dateTime = (iso: string) =>
    new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-CR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  const facts: { key: string; value: ReactNode }[] = [
    {
      key: "when",
      value: request.requestedDate
        ? formatDateTime(request.requestedDate, request.requestedTime, lang)
        : t("noDate"),
    },
    { key: "quantity", value: request.quantity },
    {
      key: "price",
      value: request.price === 0 ? t("free") : formatMoney(locale, request.price, request.currency),
    },
    { key: "stay", value: formatRange(request.stay.checkInDate, request.stay.checkoutDate, lang) },
    ...(request.stay.guestName ? [{ key: "guest", value: request.stay.guestName }] : []),
    ...(request.channel ? [{ key: "channel", value: t(`channels.${request.channel}`) }] : []),
    ...(request.status === "waiting"
      ? [{ key: "arrived", value: timeSince(locale, request.createdAt, now) }]
      : []),
  ];
  // Spec 035 FR-031: one row on desktop; on a phone, the facts as a label and value grid, and
  // «Vence» next to the status.
  return (
    <li className="card request-row">
      <div className="request-main">
        <h3>{request.name}</h3>
        <p className="muted request-property">{request.propertyName}</p>
      </div>
      <p className="request-state">
        <span className={BADGE[request.status]}>{t(`status.${request.status}`)}</span>
        {request.status === "waiting" ? (
          <span className="muted">{t("expires", { at: dateTime(request.expiresAt) })}</span>
        ) : null}
      </p>
      <dl className="request-facts" aria-label={t("facts.label")}>
        {facts.map((fact) => (
          <div key={fact.key}>
            <dt>{t(`facts.${fact.key}` as "facts.when")}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {request.answeredBy && request.answeredAt ? (
        <p className="request-extra muted">
          {t("answeredBy", {
            status: t(`status.${request.status}`),
            name: request.answeredBy,
            at: dateTime(request.answeredAt),
          })}
        </p>
      ) : null}
      {request.reasonCode ? (
        <p className="request-extra">
          {t(`reasons.${request.reasonCode}`)}
          {request.reasonText ? `: ${request.reasonText}` : ""}
        </p>
      ) : null}
      {request.note && (
        <div className="request-extra">
          <h4>{t("note")}</h4>
          {/* Guest text, shown as plain text only. */}
          <p className="transcript-text">{request.note}</p>
        </div>
      )}
      {children}
    </li>
  );
}

/** A reason from the list plus optional text for the guest (feature 008 FR-017). */
function ReasonForm({
  action,
  busy,
  onSend,
  onBack,
}: {
  action: "decline" | "cancel";
  busy: boolean;
  onSend: (body: ReasonBody) => void;
  onBack: () => void;
}) {
  const t = useTranslations("requests");
  const id = useId();
  const [reasonCode, setReasonCode] = useState<ServiceRequestReason>("unavailable");
  const [reasonText, setReasonText] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = reasonText.trim();
    onSend({ reasonCode, ...(text ? { reasonText: text } : {}) });
  }

  return (
    <form
      className="reason-form"
      onSubmit={submit}
      aria-label={t(action === "decline" ? "decline" : "cancelConfirmed")}
    >
      <fieldset className="choices">
        <legend>{t("reasonLegend")}</legend>
        {ANSWER_REASONS.map((value) => (
          <label key={value} className="checkbox">
            <input
              type="radio"
              name={`${id}-reason`}
              checked={reasonCode === value}
              onChange={() => setReasonCode(value)}
            />
            {t(`reasons.${value}`)}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-text`}>
        {t(reasonCode === "other" ? "reasonTextRequired" : "reasonText")}
      </label>
      <textarea
        id={`${id}-text`}
        value={reasonText}
        maxLength={200}
        rows={2}
        required={reasonCode === "other"}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setReasonText(event.target.value)}
      />
      <p className="field-hint" id={`${id}-hint`}>
        {t("reasonTextHint")}
      </p>
      <div className="actions">
        <button type="submit" className="button button-primary" disabled={busy}>
          {t("send")}
        </button>
        <button type="button" className="button button-secondary" onClick={onBack}>
          {t("back")}
        </button>
      </div>
    </form>
  );
}
