"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditRedemptionDetail, AuditRedemptionRow } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { auditHref, formatMoment } from "@/lib/admin/audit";
import { useAdminAccessCheck, useAdminWrite } from "../admin-actions";
import { DemoBadge } from "../demo";
import { AllFilters, allFilters, allPath, useAllMonths, type AllTabProps } from "./all-filters";
import { TextDialog } from "./audit-dialogs";
import { useAuditPage } from "./use-audit-page";
import { BackLink } from "../../shell/back-link";

/**
 * «Canjes» in «Todas las compras» (spec 033b US2; FR-015): redemptions newest first by month,
 * business or code, each with the shop, the masked code, the points, the date and «Revertido»,
 * with a redemption's panel beside them.
 */
export function RedemptionsAll({ locale, query, includeDemo, onCounts }: AllTabProps) {
  const t = useTranslations("admin.audit");
  const { month } = useAllMonths(query);
  const filters = allFilters(query);
  const { data, items, failed, reload, more } = useAuditPage<AuditRedemptionRow>(
    allPath("/api/v1/admin/redemptions", query, month),
    includeDemo,
    onCounts,
  );

  return (
    <>
      {/* Spec 035 R4: the filters above the split; a phone shows them with the list only. */}
      <div className={query.id ? "list-detail-wide-only" : undefined}>
        <AllFilters locale={locale} query={query} includeDemo={includeDemo} />
      </div>
      <div className="list-detail" data-view={query.id ? "detail" : "list"}>
        <section className="list-detail-list" aria-labelledby="audit-redemptions">
          <h2 id="audit-redemptions">
            {query.codeId && items[0]
              ? t("redemptions.forCode", { code: items[0].code.masked })
              : t("redemptions.title")}
          </h2>
          {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
          {!data && !failed ? (
            <p className="muted" role="status">
              {t("loading")}
            </p>
          ) : null}
          {data && items.length === 0 ? <p className="muted">{t("redemptions.empty")}</p> : null}
          <ul className="business-list">
            {items.map((row) => (
              <li key={row.id}>
                <Link
                  href={auditHref(locale, "all", { ...filters, id: row.id })}
                  aria-current={row.id === query.id ? "page" : undefined}
                  className="business-row"
                >
                  <span className="business-row-name">
                    {row.business.name} {row.business.demo ? <DemoBadge /> : null}
                  </span>
                  <span className="muted">
                    {formatMoment(locale, row.createdAt)} ·{" "}
                    {t("redemptions.points", { count: row.points })} · {row.code.masked}
                  </span>
                  {row.reversed ? (
                    <span className="business-row-pills">
                      <span className="badge badge-waiting">{t("redemptions.reversed")}</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          {more ? (
            <button type="button" className="button button-secondary" onClick={() => void more()}>
              {t("loadMore")}
            </button>
          ) : null}
        </section>
        <div className="list-detail-detail">
          {query.id ? (
            <RedemptionPanel
              locale={locale}
              redemptionId={query.id}
              backHref={auditHref(locale, "all", filters)}
              onChanged={() => void reload()}
            />
          ) : (
            <p className="muted list-detail-empty">{t("redemptions.select")}</p>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * One redemption for staff (FR-016): the shop, the masked code, the date, the items and the total
 * points; «Revertir canje» while it stands, then the reason, who and when.
 */
function RedemptionPanel({
  locale,
  redemptionId,
  backHref,
  onChanged,
}: {
  locale: string;
  redemptionId: string;
  backHref: string;
  onChanged: () => void;
}) {
  const t = useTranslations("admin.audit");
  const write = useAdminWrite();
  const checkAccess = useAdminAccessCheck();
  const [detail, setDetail] = useState<AuditRedemptionDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [reversing, setReversing] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const next = await apiFetch<AuditRedemptionDetail>(
          `/api/v1/admin/redemptions/${redemptionId}`,
          { signal },
        );
        if (signal?.aborted) return;
        setDetail(next);
        setFailed(false);
      } catch (caught) {
        if (signal?.aborted) return;
        setFailed(true);
        await checkAccess(caught);
      }
    },
    [redemptionId, checkAccess],
  );

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function reverse(reason: string) {
    try {
      const next = await write(() =>
        apiFetch<AuditRedemptionDetail>(`/api/v1/admin/redemptions/${redemptionId}/reverse`, {
          method: "POST",
          body: { reason },
        }),
      );
      if (!next) return;
      setDetail(next);
      setReversing(false);
      onChanged();
    } catch (caught) {
      void load();
      throw caught;
    }
  }

  const back = <BackLink href={backHref} label={t("panel.back")} className="list-detail-back" />;
  if (failed) {
    return (
      <section className="card">
        {back}
        <p className="alert alert-error">{t("redemptions.loadFailed")}</p>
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
  return (
    <section className="card invoice-panel" aria-labelledby="redemption-panel-title">
      {back}
      <h2 id="redemption-panel-title">{t("redemptions.panelTitle")}</h2>
      <p>
        <strong>{name}</strong>
        {detail.business.demo ? <DemoBadge /> : null} · {t("code", { code: detail.code.masked })}
      </p>
      <p className="muted">{formatMoment(locale, detail.createdAt)}</p>
      <h3>{t("redemptions.items")}</h3>
      <ul className="invoice-checks">
        {detail.items.map((item, index) => (
          <li key={`${item.name}-${index}`}>
            {item.name} · {t("redemptions.points", { count: item.points })}
          </li>
        ))}
        <li>
          <strong>{t("redemptions.total", { count: detail.points })}</strong>
        </li>
      </ul>
      {detail.reversal ? (
        <p className="audit-review">
          <span className="badge badge-waiting">{t("redemptions.reversedByGuidesk")}</span>{" "}
          {t("reviewedBy", {
            name: detail.reversal.by ?? t("someone"),
            date: formatMoment(locale, detail.reversal.at),
          })}
          <span className="staff-change-reason">
            {t("change.reasonLine", { reason: detail.reversal.reason })}
          </span>
        </p>
      ) : (
        <>
          <div className="row-actions">
            <button
              type="button"
              className="button button-danger-quiet"
              onClick={() => setReversing(true)}
            >
              {t("reverse.action")}
            </button>
          </div>
          <p className="muted">
            {detail.businessContact ? t("reverse.byEmail") : t("panel.noOwner")}
          </p>
        </>
      )}
      {reversing ? (
        <TextDialog
          title={t("reverse.title", { name })}
          label={t("reverse.label")}
          help={t("reverse.help", { count: detail.points })}
          confirm={t("reverse.confirm")}
          cancel={t("reverse.cancel")}
          onSubmit={reverse}
          onCancel={() => setReversing(false)}
        />
      ) : null}
    </section>
  );
}
