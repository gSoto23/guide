"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  MemberServiceRequest,
  PropertyList,
  ServiceRequestPage,
  WorkspaceContact,
} from "@guidesk/contracts";
import { Illustration, noRequestsScene } from "@guidesk/ui";
import { problemOf } from "@/lib/properties-api";
import { useWide } from "@/lib/use-wide";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { ExtrasHeader } from "./extras-header";
import { ReasonForm, type ReasonBody } from "./reason-form";
import { RequestRow } from "./request-row";
import { RequestsMonth } from "./requests-month";
import { RequestsRoute } from "./requests-route";

type List = "waiting" | "decided";
type Action = "confirm" | "decline" | "cancel";

/**
 * Extras › Pedidos (spec 032a US5, screen H10; FR-028 to FR-033, redesigned 2026-12-16): «Por
 * aprobar (N)» oldest first with «Aprobar» and «Rechazar» with a reason; «Historial» newest first,
 * where an approved one can still be cancelled; this month's numbers, where requests arrive, and
 * the note that Guidesk takes nothing from extras. The first answer wins; a stale answer reloads
 * the lists (feature 008).
 */
export function ExtrasScreen({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const wide = useWide();
  const id = useId();
  const lang = locale === "en" ? "en" : "es";
  const [properties, setProperties] = useState<{ id: string; name: string }[]>([]);
  const [contact, setContact] = useState<WorkspaceContact | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [waiting, setWaiting] = useState<ServiceRequestPage | null>(null);
  const [decided, setDecided] = useState<ServiceRequestPage | null>(null);
  const [history, setHistory] = useState(false);
  // «Historial» loads the first time it opens, and then follows every answer.
  const [historyAsked, setHistoryAsked] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [answered, setAnswered] = useState<{ list: List; index: number } | null>(null);
  const reasonButton = useRef<HTMLButtonElement | null>(null);

  const query = useCallback(
    (status: List, before?: string) => {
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
      historyAsked ? workspace.api.get<ServiceRequestPage>(query("decided")) : null,
    ]);
    setWaiting(nextWaiting);
    setDecided(nextDecided);
  }, [workspace, query, historyAsked]);

  useEffect(() => {
    void load().catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [load, errors]);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyList>("/properties?limit=100", controller.signal)
      .then((list) =>
        setProperties(
          list.items
            .filter((item) => item.status === "active")
            .map((item) => ({ id: item.id, name: item.name })),
        ),
      )
      .catch(() => undefined);
    workspace.api
      .get<WorkspaceContact>("/contact", controller.signal)
      .then(setContact)
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  // The answered request's button is gone: the keyboard goes on from the request now in its place,
  // or from the list's own control when none is left.
  useEffect(() => {
    if (!answered || (document.activeElement && document.activeElement !== document.body)) return;
    const names = document.querySelectorAll<HTMLElement>(
      `[id="${id}-${answered.list}-list"] .request-row h3`,
    );
    const next = names[answered.index] ?? names[names.length - 1];
    (next ?? document.getElementById(`${id}-${answered.list}`))?.focus();
  }, [answered, id]);

  if (!workspace) return null;

  async function more(list: List) {
    const page = list === "waiting" ? waiting : decided;
    if (!workspace || !page?.next) return;
    const next = await workspace.api.get<ServiceRequestPage>(query(list, page.next));
    const merged = { ...next, items: [...page.items, ...next.items] };
    if (list === "waiting") setWaiting(merged);
    else setDecided(merged);
  }

  async function answer(request: MemberServiceRequest, action: Action, body?: ReasonBody) {
    if (!workspace) return;
    const list = request.status === "waiting" ? "waiting" : "decided";
    const index = (list === "waiting" ? waiting : decided)?.items.indexOf(request) ?? 0;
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
      setAnswered({ list, index });
    }
  }

  function show(list: List) {
    setHistory(list === "decided");
    if (list === "decided") setHistoryAsked(true);
  }

  const bothChannels = Boolean(
    contact?.whatsappEnabled && contact.whatsappNumber && contact.emailEnabled && contact.email,
  );

  const row = (request: MemberServiceRequest) => {
    const open = answering === request.id;
    const action = request.status === "waiting" ? "decline" : "cancel";
    const answerable = request.status === "waiting" || request.status === "confirmed";
    return (
      <RequestRow
        key={request.id}
        locale={locale}
        request={request}
        wide={wide}
        showChannel={request.channel === "email" || bothChannels}
      >
        {answerable ? (
          <div className="actions">
            {request.status === "waiting" ? (
              // The founder's 2026-12-16 exception to spec 035 R1: tinted, so it stands out from
              // «Rechazar» and a list of requests still has no wall of solid green.
              <button
                type="button"
                className="button button-tint button-small"
                disabled={busy}
                onClick={() => void answer(request, "confirm")}
              >
                {t("confirm")}
              </button>
            ) : null}
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={busy}
              aria-expanded={open}
              onClick={(event) => {
                reasonButton.current = event.currentTarget;
                setAnswering(open ? null : request.id);
              }}
            >
              {t(action === "decline" ? "decline" : "cancelConfirmed")}
            </button>
          </div>
        ) : null}
        {answerable && open ? (
          <ReasonForm
            action={action}
            busy={busy}
            onSend={(body) => void answer(request, action, body)}
            onBack={() => {
              setAnswering(null);
              reasonButton.current?.focus();
            }}
          />
        ) : null}
      </RequestRow>
    );
  };

  const requests = (list: List, page: ServiceRequestPage) => (
    <>
      <ul
        id={`${id}-${list}-list`}
        className="list-plain request-list"
        aria-labelledby={`${id}-${list}`}
      >
        {page.items.map(row)}
      </ul>
      {page.next ? (
        <p>
          <button type="button" className="button button-secondary" onClick={() => void more(list)}>
            {t("more")}
          </button>
        </p>
      ) : null}
    </>
  );

  const waitingList = !waiting ? null : waiting.items.length === 0 ? (
    <div className="empty-state">
      <Illustration data={noRequestsScene} width={160} />
      <p>{t("emptyWaiting")}</p>
    </div>
  ) : (
    requests("waiting", waiting)
  );
  const decidedList = !decided ? (
    <LoadingSkeleton label={t("historyLoading")} />
  ) : decided.items.length === 0 ? (
    <p className="muted">{t("emptyDecided")}</p>
  ) : (
    requests("decided", decided)
  );

  const filter =
    properties.length > 1 ? (
      <div>
        <label className="visually-hidden" htmlFor={`${id}-property`}>
          {t("filterProperty")}
        </label>
        <select
          id={`${id}-property`}
          value={propertyId}
          onChange={(event) => setPropertyId(event.target.value)}
        >
          <option value="">{t(wide ? "allProperties" : "allShort")}</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.name}
            </option>
          ))}
        </select>
      </div>
    ) : null;
  const month = <RequestsMonth locale={locale} workspace={workspace} version={version} />;
  // The API counts every house; with one chosen, its own list gives the number.
  const pending = !waiting
    ? 0
    : propertyId
      ? `${waiting.items.length}${waiting.next ? "+" : ""}`
      : waiting.waiting;
  const view = (list: List, text: string) => (
    <button
      type="button"
      className="button"
      id={`${id}-${list}`}
      aria-pressed={history === (list === "decided")}
      onClick={() => show(list)}
    >
      {text}
    </button>
  );
  const pendingTitle = t("pendingTitle", { count: pending });

  return (
    <section aria-labelledby={`${id}-title`}>
      <ExtrasHeader
        locale={locale}
        current="requests"
        waiting={waiting?.waiting ?? null}
        titleId={`${id}-title`}
      />
      {waiting && wide ? month : null}
      {waiting ? (
        <div className="extras-bar">
          {wide ? (
            <div className="segmented" role="group" aria-label={t("view.label")}>
              {view("waiting", pendingTitle)}
              {view("decided", t("history"))}
            </div>
          ) : (
            <h2 id={`${id}-waiting`} tabIndex={-1}>
              {t("pendingShort")}
            </h2>
          )}
          {filter}
        </div>
      ) : null}
      <div role="status" aria-live="polite">
        {message && (
          <p className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`}>
            {message.text}
          </p>
        )}
      </div>
      {!waiting ? (
        message ? null : (
          <LoadingSkeleton label={t("loading")} />
        )
      ) : wide ? (
        <>
          <h2 className="visually-hidden">{history ? t("history") : pendingTitle}</h2>
          {history ? decidedList : waitingList}
        </>
      ) : (
        <>
          {waitingList}
          <h2 className="requests-history">
            <button
              type="button"
              id={`${id}-decided`}
              aria-expanded={history}
              onClick={() => show(history ? "waiting" : "decided")}
            >
              {t("history")}
            </button>
          </h2>
          {history ? decidedList : null}
          {month}
        </>
      )}
      {waiting ? (
        <div className="extras-foot">
          {contact ? <RequestsRoute locale={locale} contact={contact} /> : null}
          <p>{t("noCommission")}</p>
        </div>
      ) : null}
    </section>
  );
}
