"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditPurchaseDetail } from "@guidesk/contracts";
import { formatDistance } from "@guidesk/domain";
import { check, Icon } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import { formatMoment } from "@/lib/admin/audit";
import { formatColones } from "@/lib/provider/format";
import { Modal } from "../../modal";
import { RowMenu } from "../../row-menu";
import { useAdminAccessCheck, useAdminWrite } from "../admin-actions";
import { TextDialog, useAuditProblemText } from "./audit-dialogs";
import { CorrectDialog } from "./staff-change-dialogs";
import { BackLink } from "../../shell/back-link";

/**
 * One purchase for staff (spec 033 FR-018, FR-019, FR-021 to FR-023, UI plan A4
 * `InvoiceReviewPanel`; spec 039 drawing 05): the receipt beside the amount to compare with it,
 * viewable full size; what is odd as a sentence; the code, commission, validation and who
 * registered it; and «La foto coincide» or «Pedir aclaración», which reaches the business's owners
 * by email. A purchase without a photo is «Sin foto» and closes with «Marcar revisada». Spec 033b
 * (FR-014): «Corregir monto» and «Anular compra» in «…» for a live purchase, and Guidesk's
 * changes newest first.
 */
export function InvoiceReviewPanel({
  locale,
  purchaseId,
  position = null,
  backHref,
  onChanged,
}: {
  locale: string;
  purchaseId: string;
  /** «1 de 4»: where it is in the list beside it. */
  position?: { index: number; total: number } | null;
  backHref: string;
  onChanged: () => void;
}) {
  const t = useTranslations("admin.audit");
  const write = useAdminWrite();
  const checkAccess = useAdminAccessCheck();
  const problemText = useAuditProblemText();
  const [detail, setDetail] = useState<AuditPurchaseDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [asking, setAsking] = useState(false);
  const [changing, setChanging] = useState<"correct" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const money = (amount: number) => formatColones(locale, amount);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const next = await apiFetch<AuditPurchaseDetail>(`/api/v1/admin/purchases/${purchaseId}`, {
          signal,
        });
        if (signal?.aborted) return;
        setDetail(next);
        setFailed(false);
      } catch (caught) {
        if (signal?.aborted) return;
        setFailed(true);
        await checkAccess(caught);
      }
    },
    [purchaseId, checkAccess],
  );

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    setMessage(null);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function review(
    body: { outcome: "correct" } | { outcome: "clarification"; question: string },
  ) {
    const next = await write(() =>
      apiFetch<AuditPurchaseDetail>(`/api/v1/admin/purchases/${purchaseId}/review`, {
        method: "POST",
        body,
      }),
    );
    if (!next) return;
    setDetail(next);
    setAsking(false);
    onChanged();
  }

  /** A staff correction or cancellation; on a refusal the detail reloads to show the purchase now. */
  async function change(
    action: "correct" | "cancel",
    body: { totalCrc?: number; expectedTotalCrc: number; reason: string },
  ) {
    try {
      const next = await write(() =>
        apiFetch<AuditPurchaseDetail>(`/api/v1/admin/purchases/${purchaseId}/${action}`, {
          method: "POST",
          body,
        }),
      );
      if (!next) return;
      setDetail(next);
      setChanging(null);
      onChanged();
    } catch (caught) {
      void load();
      throw caught;
    }
  }

  async function markCorrect() {
    setBusy(true);
    setMessage(null);
    try {
      await review({ outcome: "correct" });
    } catch (caught) {
      setMessage(problemText(caught));
      await load();
    } finally {
      setBusy(false);
    }
  }

  const back = <BackLink href={backHref} label={t("panel.back")} className="list-detail-back" />;
  if (failed) {
    return (
      <section className="card">
        {back}
        <p className="alert alert-error">{t("panel.loadFailed")}</p>
      </section>
    );
  }
  if (!detail) {
    return (
      <section className="card">
        {back}
        <p className="muted" role="status">
          {t("loading")}
        </p>
      </section>
    );
  }

  const name = detail.business.name;
  const live = detail.state !== "cancelled";
  const open = live && detail.review !== "correct";
  const localeTag = locale === "en" ? "en-US" : "es-CR";
  const when = new Intl.DateTimeFormat(localeTag, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Costa_Rica",
  })
    .format(new Date(detail.deviceTime))
    .replace(".", "");
  const clock = (iso: string) =>
    new Intl.DateTimeFormat(localeTag, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "America/Costa_Rica",
    }).format(new Date(iso));
  const odd = [
    detail.location.kind === "away"
      ? t("panel.away", { distance: formatDistance(detail.location.meters, locale) })
      : null,
    detail.late
      ? t("panel.late", {
          made: formatMoment(locale, detail.deviceTime),
          arrived: formatMoment(locale, detail.receivedAt),
        })
      : null,
    detail.oddTime ? t("panel.oddTime") : null,
    detail.codeWarned ? t("panel.codeWarned") : null,
  ].filter((line): line is string => line !== null);
  const facts: [string, string][] = [
    [t("panel.code"), detail.code.masked],
    [t("panel.commission"), money(detail.commissionCrc)],
    [t("panel.validated"), clock(detail.validatedAt)],
    ...(detail.registeredBy
      ? [[t("panel.registeredBy"), t(`panel.roles.${detail.registeredBy}`)] as [string, string]]
      : []),
    ...(detail.location.kind === "away"
      ? []
      : [
          [t("location.label"), t(`location.${detail.location.kind}`, { distance: "" })] as [
            string,
            string,
          ],
        ]),
  ];
  return (
    <section className="card invoice-panel" aria-labelledby="invoice-panel-title">
      {back}
      <div className="invoice-head">
        <div>
          <h2 id="invoice-panel-title">{name}</h2>
          <p className="muted">{position ? t("panel.when", { when, ...position }) : when}</p>
        </div>
        {live ? (
          <RowMenu
            label={t("panel.more")}
            items={[
              { label: t("change.correct"), onSelect: () => setChanging("correct") },
              { label: t("change.cancel"), danger: true, onSelect: () => setChanging("cancel") },
            ]}
          />
        ) : null}
      </div>
      <div className="invoice-body">
        {detail.photo ? (
          <button
            type="button"
            className="invoice-receipt"
            aria-label={t("panel.zoom")}
            onClick={() => setZoom(true)}
          >
            <img src={detail.photo.url} alt={t("panel.photoAlt", { name })} />
          </button>
        ) : (
          <p className="invoice-receipt invoice-receipt-empty">
            <span className="badge">{t("flags.noPhoto")}</span>
            <span className="muted">
              {t(detail.hasPhoto ? "panel.photoMissing" : "panel.noPhoto")}
            </span>
          </p>
        )}
        <div className="invoice-facts">
          <p className="muted">{t("panel.amountLabel")}</p>
          <p className="invoice-amount">{money(detail.totalCrc)}</p>
          {odd.map((line) => (
            <p key={line} className="alert alert-warning">
              {line}
            </p>
          ))}
          {detail.state !== "registered" ? (
            <p className="alert alert-info">{t(`states.${detail.state}`)}</p>
          ) : null}
          <dl className="invoice-rows">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {detail.reviewDetail ? (
        <p className="audit-review">
          <span className="badge">{t(`review.${detail.review}`)}</span>{" "}
          {t("reviewedBy", {
            name: detail.reviewDetail.by ?? t("someone"),
            date: formatMoment(locale, detail.reviewDetail.at),
          })}
          {detail.reviewDetail.question ? (
            <span className="muted">
              {" "}
              {t("panel.question", { question: detail.reviewDetail.question })}
            </span>
          ) : null}
        </p>
      ) : null}
      {detail.staffChanges.length > 0 ? (
        <section aria-labelledby="staff-changes-title" className="staff-changes">
          <h3 id="staff-changes-title">{t("change.history")}</h3>
          <ul>
            {detail.staffChanges.map((item) => (
              <li key={`${item.kind}-${item.at}`}>
                <strong>
                  {item.kind === "correction" && item.totalAfterCrc !== null
                    ? t("change.corrected", {
                        from: money(item.totalBeforeCrc),
                        to: money(item.totalAfterCrc),
                      })
                    : t("change.cancelled", { amount: money(item.totalBeforeCrc) })}
                </strong>{" "}
                <span className="muted">
                  {t("reviewedBy", {
                    name: item.by ?? t("someone"),
                    date: formatMoment(locale, item.at),
                  })}
                </span>
                <span className="staff-change-reason">
                  {t("change.reasonLine", { reason: item.reason })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {message ? (
        <p className="alert alert-error" role="alert">
          {message}
        </p>
      ) : null}
      {open ? (
        <div className="invoice-actions">
          <div className="row-actions">
            {detail.review === "pending" ? (
              <button
                type="button"
                className="button button-secondary"
                disabled={busy || !detail.businessContact}
                onClick={() => setAsking(true)}
              >
                {t("panel.clarify")}
              </button>
            ) : null}
            <button
              type="button"
              className="button button-primary"
              disabled={busy}
              onClick={() => void markCorrect()}
            >
              <Icon data={check} size={18} />
              {detail.hasPhoto ? t("panel.correct") : t("panel.reviewed")}
            </button>
          </div>
          {detail.review === "pending" ? (
            <p className="muted">
              {detail.businessContact ? t("panel.byEmail") : t("panel.noOwner")}
            </p>
          ) : null}
        </div>
      ) : null}
      {zoom && detail.photo ? (
        <Modal titleId="invoice-zoom-title" onClose={() => setZoom(false)} className="invoice-zoom">
          <h2 id="invoice-zoom-title" tabIndex={-1}>
            {t("panel.zoomTitle", { name })}
          </h2>
          <img src={detail.photo.url} alt={t("panel.photoAlt", { name })} />
          <div className="actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setZoom(false)}
            >
              {t("panel.close")}
            </button>
          </div>
        </Modal>
      ) : null}
      {changing === "correct" ? (
        <CorrectDialog
          locale={locale}
          detail={detail}
          onSubmit={(totalCrc, reason) =>
            change("correct", { totalCrc, expectedTotalCrc: detail.totalCrc, reason })
          }
          onCancel={() => setChanging(null)}
        />
      ) : null}
      {changing === "cancel" ? (
        <TextDialog
          title={t("cancel.title", { name })}
          label={t("cancel.label")}
          help={t("cancel.help", {
            amount: money(detail.totalCrc),
            commission: money(detail.commissionCrc),
          })}
          confirm={t("cancel.confirm")}
          cancel={t("cancel.cancel")}
          onSubmit={(reason) => change("cancel", { expectedTotalCrc: detail.totalCrc, reason })}
          onCancel={() => setChanging(null)}
        />
      ) : null}
      {asking ? (
        <TextDialog
          title={t("question.title", { name })}
          label={t("question.label")}
          help={t("question.help")}
          confirm={t("question.confirm")}
          cancel={t("question.cancel")}
          onSubmit={(question) => review({ outcome: "clarification", question })}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </section>
  );
}
