"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type {
  MemberServiceRequest,
  ServiceRequestPage,
  WorkspaceContact,
} from "@guidesk/contracts";
import { Illustration, noRequestsScene } from "@guidesk/ui";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { RowMenu } from "@/components/row-menu";
import { LoadingSkeleton } from "../loading-skeleton";
import { announceWaiting } from "../shell/extras-count";
import { ExtrasHeader } from "./extras-header";
import { HouseFilter, useExtrasHouses } from "./house-filter";
import { ReasonForm, type ReasonBody } from "./reason-form";
import { RequestRow, UpcomingRow } from "./request-row";
import { RequestsMonth } from "./requests-month";
import { RequestsRoute } from "./requests-route";

type List = "waiting" | "upcoming";
type Action = "confirm" | "decline" | "cancel";

/**
 * Extras › Pedidos (spec 032a US5; spec 039, drawings 17 and 21): «Por aprobar» oldest first with
 * «Rechazar» with a reason and «Aprobar»; «Ya aprobados, por cumplir» the soonest first, where an
 * approved one can still be cancelled from its «…» menu; the month's card; where requests arrive
 * and the note that Guidesk takes nothing from extras. The first answer wins; a stale answer reloads
 * the lists (feature 008). The house filter narrows all of it.
 */
export function ExtrasScreen({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const { houses, propertyId, choose } = useExtrasHouses(workspace);
  const id = useId();
  const lang = locale === "en" ? "en" : "es";
  const [contact, setContact] = useState<WorkspaceContact | null>(null);
  const [waiting, setWaiting] = useState<ServiceRequestPage | null>(null);
  const [upcoming, setUpcoming] = useState<ServiceRequestPage | null>(null);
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
    if (!workspace || propertyId === null) return;
    const [nextWaiting, nextUpcoming] = await Promise.all([
      workspace.api.get<ServiceRequestPage>(query("waiting")),
      workspace.api.get<ServiceRequestPage>(query("upcoming")),
    ]);
    setWaiting(nextWaiting);
    setUpcoming(nextUpcoming);
    // The workspace's count, whatever the house filter: the menu's «Extras» shows it too.
    announceWaiting(workspace.workspaceId, nextWaiting.waiting);
  }, [workspace, query, propertyId]);

  useEffect(() => {
    void load().catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [load, errors]);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<WorkspaceContact>("/contact", controller.signal)
      .then(setContact)
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  // The answered request's buttons are gone: the keyboard goes on from the request now in its
  // place, or from the list's title when none is left.
  useEffect(() => {
    if (!answered || (document.activeElement && document.activeElement !== document.body)) return;
    const names = document.querySelectorAll<HTMLElement>(`[id="${id}-${answered.list}-list"] h3`);
    const next = names[answered.index] ?? names[names.length - 1];
    (next ?? document.getElementById(`${id}-${answered.list}`))?.focus();
  }, [answered, id]);

  if (!workspace) return null;

  async function more(list: List) {
    const page = list === "waiting" ? waiting : upcoming;
    if (!workspace || !page?.next) return;
    const next = await workspace.api.get<ServiceRequestPage>(query(list, page.next));
    const merged = { ...next, items: [...page.items, ...next.items] };
    if (list === "waiting") setWaiting(merged);
    else setUpcoming(merged);
  }

  async function answer(request: MemberServiceRequest, action: Action, body?: ReasonBody) {
    if (!workspace) return;
    const list: List = request.status === "waiting" ? "waiting" : "upcoming";
    const index = (list === "waiting" ? waiting : upcoming)?.items.indexOf(request) ?? 0;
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

  const reasonForm = (request: MemberServiceRequest, action: "decline" | "cancel") =>
    answering === request.id ? (
      <ReasonForm
        action={action}
        busy={busy}
        onSend={(body) => void answer(request, action, body)}
        onBack={() => {
          setAnswering(null);
          reasonButton.current?.focus();
        }}
      />
    ) : null;

  const pendingRow = (request: MemberServiceRequest) => (
    <RequestRow key={request.id} locale={locale} request={request}>
      <div className="actions">
        <button
          type="button"
          className="button button-secondary button-small"
          disabled={busy}
          aria-expanded={answering === request.id}
          onClick={(event) => {
            reasonButton.current = event.currentTarget;
            setAnswering(answering === request.id ? null : request.id);
          }}
        >
          {t("decline")}
        </button>
        {/* The founder's 2026-12-16 exception to spec 035 R1: tinted, so a list of requests has
            no wall of solid green and the page keeps one filled button, «Nuevo extra». */}
        <button
          type="button"
          className="button button-tint button-small"
          disabled={busy}
          onClick={() => void answer(request, "confirm")}
        >
          {t("confirm")}
        </button>
      </div>
      {reasonForm(request, "decline")}
    </RequestRow>
  );

  const upcomingRow = (request: MemberServiceRequest) => (
    <UpcomingRow key={request.id} locale={locale} request={request}>
      <RowMenu
        label={t("upcomingMore", { name: request.name })}
        items={[
          {
            label: t("cancelRequest"),
            disabled: busy,
            onSelect: () => {
              // «Volver» goes back to this row's «…», where the menu leaves the focus.
              reasonButton.current = document.querySelector<HTMLButtonElement>(
                `[data-request="${request.id}"] .row-menu-button`,
              );
              setAnswering(request.id);
            },
          },
        ]}
      />
      {reasonForm(request, "cancel")}
    </UpcomingRow>
  );

  const list = (
    name: List,
    page: ServiceRequestPage,
    row: (request: MemberServiceRequest) => ReactNode,
  ) => (
    <>
      <ul id={`${id}-${name}-list`} className={`list-plain ${name}-list`}>
        {page.items.map(row)}
      </ul>
      {page.next ? (
        <p className="extras-more">
          <button type="button" className="button button-secondary" onClick={() => void more(name)}>
            {t("more")}
          </button>
        </p>
      ) : null}
    </>
  );

  return (
    <section aria-labelledby={`${id}-title`}>
      <ExtrasHeader
        locale={locale}
        current="requests"
        waiting={waiting?.waiting ?? null}
        titleId={`${id}-title`}
        propertyId={propertyId ?? ""}
        canAdd={workspace.canManage}
        filter={<HouseFilter houses={houses} propertyId={propertyId ?? ""} onChoose={choose} />}
      />
      <div role="status" aria-live="polite">
        {message && (
          <p className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`}>
            {message.text}
          </p>
        )}
      </div>
      {!waiting || !upcoming ? (
        message ? null : (
          <LoadingSkeleton label={t("loading")} />
        )
      ) : (
        <>
          <section className="extras-pending" aria-labelledby={`${id}-waiting`}>
            <h2 id={`${id}-waiting`} tabIndex={-1}>
              {t("pending")}
            </h2>
            {waiting.items.length === 0 ? (
              <div className="empty-state">
                <Illustration data={noRequestsScene} width={160} />
                <p>{t("emptyWaiting")}</p>
              </div>
            ) : (
              list("waiting", waiting, pendingRow)
            )}
          </section>
          <div className="extras-columns">
            <section className="extras-upcoming" aria-labelledby={`${id}-upcoming`}>
              <h2 id={`${id}-upcoming`} tabIndex={-1}>
                {t("upcoming")}
              </h2>
              {upcoming.items.length === 0 ? (
                <p className="extras-none">{t("emptyUpcoming")}</p>
              ) : (
                list("upcoming", upcoming, upcomingRow)
              )}
            </section>
            <RequestsMonth
              locale={locale}
              workspace={workspace}
              propertyId={propertyId ?? ""}
              version={version}
            />
          </div>
          <p className="extras-foot">
            {contact ? (
              <>
                <RequestsRoute locale={locale} contact={contact} />
                {" · "}
              </>
            ) : null}
            {t("noCommission")}
          </p>
        </>
      )}
    </section>
  );
}
