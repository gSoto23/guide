"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditPurchaseDetail } from "@guidesk/contracts";
import { formatDistance } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { formatMoment } from "@/lib/admin/audit";
import { formatColones } from "@/lib/provider/format";
import { Modal } from "../../modal";
import { useAdminAccessCheck, useAdminWrite } from "../admin-actions";
import { DemoBadge } from "../demo";
import { TextDialog, useAuditProblemText } from "./audit-dialogs";
import { CorrectDialog } from "./staff-change-dialogs";
import { BackLink } from "../../shell/back-link";

/**
 * One purchase for staff (spec 033 FR-018, FR-019, FR-021 to FR-023, UI plan A4
 * `InvoiceReviewPanel`): the photo through a short-lived link, viewable full size; the amount to
 * compare with it; each check paired with text; both times; and «Factura correcta» or «Pedir
 * aclaración», which reaches the business's owners by email. Spec 033b (FR-014): «Corregir monto»
 * and «Anular compra» for a live purchase, and Guidesk's changes newest first.
 */
export function InvoiceReviewPanel({
  locale,
  purchaseId,
  backHref,
  onChanged,
}: {
  locale: string;
  purchaseId: string;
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
  return (
    <section className="card invoice-panel" aria-labelledby="invoice-panel-title">
      {back}
      <h2 id="invoice-panel-title">{t("panel.title")}</h2>
      <p>
        <strong>{name}</strong>
        {detail.business.demo ? <DemoBadge /> : null} · {t("code", { code: detail.code.masked })}
      </p>
      <p className="muted">
        {formatMoment(locale, detail.deviceTime)} · {money(detail.totalCrc)}
      </p>
      {detail.photo ? (
        <div className="invoice-photo">
          <img src={detail.photo.url} alt={t("panel.photoAlt", { name })} />
          <button type="button" className="button button-quiet" onClick={() => setZoom(true)}>
            {t("panel.zoom")}
          </button>
        </div>
      ) : (
        <p className="muted">{t(detail.hasPhoto ? "panel.photoMissing" : "panel.noPhoto")}</p>
      )}
      <ul className="invoice-checks">
        <li>
          <strong>{t("panel.amount", { amount: money(detail.totalCrc) })}</strong>{" "}
          <span className="muted">{t("panel.compare")}</span>
        </li>
        <li>
          {t("location.label")}:{" "}
          <span className={detail.location.kind === "away" ? "badge badge-waiting" : undefined}>
            {t(`location.${detail.location.kind}`, {
              distance:
                detail.location.kind === "away"
                  ? formatDistance(detail.location.meters, locale)
                  : "",
            })}
          </span>
        </li>
        <li>
          {t("panel.times", {
            made: formatMoment(locale, detail.deviceTime),
            arrived: formatMoment(locale, detail.receivedAt),
          })}
          {detail.late ? <span className="badge badge-waiting">{t("flags.late")}</span> : null}
        </li>
        <li className="muted">
          {t("panel.validated", { time: formatMoment(locale, detail.validatedAt) })}
        </li>
        {detail.oddTime ? <li>{t("panel.oddTime")}</li> : null}
        {detail.codeWarned ? <li>{t("panel.codeWarned")}</li> : null}
        <li className="muted">{t("panel.commission", { amount: money(detail.commissionCrc) })}</li>
        {detail.state !== "registered" ? <li>{t(`states.${detail.state}`)}</li> : null}
      </ul>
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
        <>
          <div className="row-actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void markCorrect()}
            >
              {t("panel.correct")}
            </button>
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
          </div>
          {detail.review === "pending" ? (
            <p className="muted">
              {detail.businessContact ? t("panel.byEmail") : t("panel.noOwner")}
            </p>
          ) : null}
        </>
      ) : null}
      {live ? (
        <div className="row-actions staff-change-actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => setChanging("correct")}
          >
            {t("change.correct")}
          </button>
          <button
            type="button"
            className="button button-danger-quiet"
            disabled={busy}
            onClick={() => setChanging("cancel")}
          >
            {t("change.cancel")}
          </button>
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
