"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { check, Icon } from "@guidesk/ui";
import { useTranslations } from "next-intl";
import type { AdminPayoutHost, AdminPayouts } from "@guidesk/contracts";
import { apiDownload, apiFetch } from "@/lib/api";
import { focusSoon } from "@/lib/admin/focus";
import { PAYOUT_STEPS, payoutStatusClass, saveFile } from "@/lib/admin/payouts";
import { costaRicaToday } from "@/lib/money";
import { problemOf } from "@/lib/properties-api";
import {
  formatColones,
  formatLongDay,
  formatMonthName,
  formatShortDay,
  formatShortDate,
} from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { StatTile, StatTiles } from "../stat-tile";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";
import { MarkPayoutsPaidDialog, PAYOUT_PROBLEMS } from "./payout-dialogs";

type Notice = { kind: "success" | "error"; text: string } | null;

/**
 * «Pagos» (spec 031 US5, screen A6; FR-031 to FR-037; spec 039 drawing 07): the month's payout in
 * three steps (download the bank list, pay at the bank, mark them paid), its numbers, each host's
 * status (a table from 1024 px, stacked rows below) with «Pedir datos», the bank export that
 * freezes the ready payouts (passkey), the pending batch with «Marcar como pagados», and the
 * earlier payouts. Full payout details appear only in the downloaded list.
 */
export function PayoutsPage({ locale }: { locale: string }) {
  const t = useTranslations("admin.payouts");
  const errors = useTranslations("errors");
  const [data, setData] = useState<AdminPayouts | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const write = useAdminWrite();
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);
  const money = (amount: number) => formatColones(locale, amount);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await apiFetch<AdminPayouts>("/api/v1/admin/payouts", {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setData(next);
      setFailed(false);
    } catch (caught) {
      if (controller.signal.aborted) return;
      setFailed(true);
      await checkAccess(caught);
    }
  }, [checkAccess]);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  const problemText = (caught: unknown) => {
    const code = problemOf(caught)?.code ?? "internal_error";
    if ((PAYOUT_PROBLEMS as readonly string[]).includes(code)) {
      return t(`problems.${code as (typeof PAYOUT_PROBLEMS)[number]}`);
    }
    return errors.has(code) ? errors(code) : errors("internal_error");
  };

  async function requestDetails(host: AdminPayoutHost) {
    setNotice(null);
    try {
      await apiFetch("/api/v1/admin/payouts/request-details", {
        method: "POST",
        body: { workspaceId: host.workspaceId },
      });
      setNotice({ kind: "success", text: t("requestedNotice", { name: host.name }) });
      await load();
    } catch (caught) {
      setNotice({ kind: "error", text: problemText(caught) });
    }
  }

  async function exportList() {
    setNotice(null);
    setBusy(true);
    try {
      const file = await write(() =>
        apiDownload("/api/v1/admin/payouts/export", { method: "POST" }),
      );
      if (file) {
        saveFile(file.blob, file.filename ?? "guidesk-pagos.csv");
        setNotice({ kind: "success", text: t("exported") });
        await load();
      }
    } catch (caught) {
      setNotice({ kind: "error", text: problemText(caught) });
    } finally {
      setBusy(false);
    }
  }

  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const status = (host: AdminPayoutHost) => {
    const waitingFor = host.waitingBusinesses;
    return (
      <>
        <span className={payoutStatusClass(host.status)}>
          {t(`status.${host.status}`, {
            count: waitingFor.length,
            month: host.rollsTo ? formatMonthName(locale, host.rollsTo) : "",
          })}
        </span>
        {host.status === "waiting" && waitingFor.length > 0 ? (
          <span className="muted">
            {t("notPaid", { count: waitingFor.length, names: list.format(waitingFor) })}
          </span>
        ) : null}
        {host.status === "missing_details" && host.detailsRequestedAt ? (
          <span className="muted">
            {t("requested", {
              date: formatShortDay(locale, costaRicaToday(new Date(host.detailsRequestedAt))),
            })}
          </span>
        ) : null}
      </>
    );
  };
  const details = (host: AdminPayoutHost) =>
    host.hint ?? <span className="muted">{t("noDetails")}</span>;
  const askButton = (host: AdminPayoutHost) =>
    host.status === "missing_details" && !host.detailsRequestedAt ? (
      <button
        type="button"
        className="button button-small button-tint"
        onClick={() => void requestDetails(host)}
      >
        {t("requestDetails")}
        <span className="visually-hidden"> {host.name}</span>
      </button>
    ) : null;

  const batch = data?.pendingBatch ?? null;
  const batchTotal = batch ? batch.payouts.reduce((sum, payout) => sum + payout.amountCrc, 0) : 0;
  const changed = batch ? batch.payouts.filter((payout) => payout.detailsChanged) : [];
  const missing = (data?.hosts ?? []).filter((host) => host.status === "missing_details");
  /** Before the export the list is the next step; once a batch is frozen, paying at the bank. */
  const current = batch ? 1 : 0;

  return (
    <section aria-labelledby="payouts-title">
      <PageHeader
        title={t("title")}
        titleId="payouts-title"
        help={data ? t("help", { date: formatLongDay(locale, data.payoutOn) }) : undefined}
        action={
          data && !batch ? (
            <button
              type="button"
              className="button button-primary"
              disabled={busy || data.tiles.ready.count === 0}
              aria-describedby="payouts-export-help"
              onClick={() => void exportList()}
            >
              {t("export")}
            </button>
          ) : undefined
        }
      />
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {notice ? (
        <p
          className={notice.kind === "success" ? "alert alert-success" : "alert alert-error"}
          role={notice.kind === "success" ? "status" : "alert"}
        >
          {notice.text}
        </p>
      ) : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data ? (
        <>
          <ol className="payout-steps" aria-label={t("steps.label")}>
            {PAYOUT_STEPS.map((step, index) => (
              <li
                key={step}
                className={index < current ? "is-done" : undefined}
                aria-current={index === current ? "step" : undefined}
              >
                <span className="payout-step-number" aria-hidden="true">
                  {index < current ? <Icon data={check} size={14} /> : index + 1}
                </span>
                <span>
                  {t(`steps.${step}`)}
                  {index < current ? (
                    <span className="visually-hidden"> {t("steps.done")}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
          {!batch ? (
            <p className="visually-hidden" id="payouts-export-help">
              {t("exportHelp")}
            </p>
          ) : null}
          {batch ? (
            <section className="card payout-batch" aria-labelledby="payouts-batch">
              <h2 id="payouts-batch">
                {t("pending.title", { date: formatLongDay(locale, batch.payoutOn) })}
              </h2>
              <p>
                {t("pending.summary", {
                  count: batch.payouts.length,
                  amount: money(batchTotal),
                  exports: batch.exportCount,
                })}
              </p>
              <p className="muted">{t("pending.help")}</p>
              {changed.length > 0 ? (
                <p className="alert alert-warning">
                  {t("pending.detailsChanged", {
                    names: changed
                      .map((payout) => payout.name || t("pending.deletedHost"))
                      .join(", "),
                  })}
                </p>
              ) : null}
              <div className="actions">
                <button
                  type="button"
                  className="button button-primary"
                  data-focus="payouts-mark-paid"
                  onClick={() => setPaying(true)}
                >
                  {t("pending.markPaid")}
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() => void exportList()}
                >
                  {t("pending.download")}
                </button>
              </div>
            </section>
          ) : null}
          <StatTiles joined>
            <StatTile
              label={t("tiles.ready")}
              value={money(data.tiles.ready.amountCrc)}
              period={t("tiles.hosts", { count: data.tiles.ready.count })}
            />
            <StatTile
              label={t("tiles.missing")}
              value={money(missing.reduce((sum, host) => sum + host.amountCrc, 0))}
              period={t("tiles.hosts", { count: missing.length })}
            />
            <StatTile
              label={t("tiles.waiting")}
              value={money(data.tiles.waiting.amountCrc)}
              period={t("tiles.hosts", { count: data.tiles.waiting.count })}
            />
          </StatTiles>
          {data.hosts.length === 0 ? <p className="muted">{t("empty")}</p> : null}
          {data.hosts.length > 0 ? (
            <>
              {/* Its cells don't wrap: when it scrolls sideways, the keyboard can scroll it too. */}
              <div
                className="table-scroll ledger-table"
                role="region"
                aria-labelledby="payouts-table-caption"
                tabIndex={0}
              >
                <table className="data-table">
                  <caption className="visually-hidden" id="payouts-table-caption">
                    {t("caption", { date: formatLongDay(locale, data.payoutOn) })}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("columns.host")}</th>
                      <th scope="col">{t("columns.details")}</th>
                      <th scope="col" className="num">
                        {t("columns.purchases")}
                      </th>
                      <th scope="col" className="num">
                        {t("columns.amount")}
                      </th>
                      <th scope="col">{t("columns.status")}</th>
                      <th scope="col" className="row-actions">
                        <span className="visually-hidden">{t("columns.actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.hosts.map((host) => (
                      <tr key={host.workspaceId}>
                        <th scope="row">{host.name}</th>
                        <td>{details(host)}</td>
                        <td className="num">{host.purchases}</td>
                        <td className="num payout-amount">{money(host.amountCrc)}</td>
                        <td className="account-cell">{status(host)}</td>
                        <td className="row-actions">{askButton(host)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="ledger-rows">
                {data.hosts.map((host) => (
                  <li key={host.workspaceId} className="ledger-row account-row">
                    <div>
                      <p className="ledger-row-name">{host.name}</p>
                      <p className="muted">
                        {t("rowSummary", {
                          details: host.hint ?? t("noDetails"),
                          purchases: host.purchases,
                          amount: money(host.amountCrc),
                        })}
                      </p>
                      <p className="account-cell">{status(host)}</p>
                    </div>
                    {askButton(host)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <section className="payout-history" aria-labelledby="payouts-batches">
            <h2 id="payouts-batches">{t("batches.title")}</h2>
            {data.batches.length === 0 ? <p className="muted">{t("batches.none")}</p> : null}
            {data.batches.length > 0 ? (
              <ul className="card payout-history-list">
                {data.batches.map((closed) => {
                  const paid = closed.payouts.filter((payout) => payout.status === "paid");
                  return (
                    <li key={closed.id}>
                      <span className="payout-history-day">
                        {formatShortDate(locale, closed.payoutOn)}
                      </span>
                      <span className="muted">{t("batches.hosts", { count: paid.length })}</span>
                      <span className="payout-history-amount">
                        {money(paid.reduce((sum, payout) => sum + payout.amountCrc, 0))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        </>
      ) : null}
      {paying && batch ? (
        <MarkPayoutsPaidDialog
          batch={batch}
          locale={locale}
          onDone={(closed) => {
            setPaying(false);
            setNotice({
              kind: "success",
              text: t("paidNotice", {
                count: closed.payouts.filter((payout) => payout.status === "paid").length,
              }),
            });
            void load();
          }}
          onCancel={() => {
            setPaying(false);
            focusSoon("payouts-mark-paid");
          }}
        />
      ) : null}
    </section>
  );
}
