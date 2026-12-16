"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AdminPayoutHost, AdminPayouts } from "@guidesk/contracts";
import { apiDownload, apiFetch } from "@/lib/api";
import { withDemo } from "@/lib/admin/demo";
import { focusSoon } from "@/lib/admin/focus";
import { payoutStatusClass, saveFile } from "@/lib/admin/payouts";
import { costaRicaToday } from "@/lib/money";
import { problemOf } from "@/lib/properties-api";
import {
  formatColones,
  formatLongDay,
  formatMonthName,
  formatShortDay,
} from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { StatTile, StatTiles } from "../stat-tile";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";
import { AdminFilters, DemoBadge } from "./demo";
import { MarkPayoutsPaidDialog, PAYOUT_PROBLEMS } from "./payout-dialogs";

type Notice = { kind: "success" | "error"; text: string } | null;

/**
 * «Pagos a hosts» (spec 031 US5, screen A6; FR-031 to FR-037): the month's payout with its tiles,
 * each host's status (a table from 1024 px, stacked rows below), «Pedir datos», the bank export
 * that freezes the ready payouts (passkey), the pending batch with «Marcar como pagados», and the
 * closed batches. Full payout details appear only in the downloaded list.
 */
export function PayoutsPage({ locale }: { locale: string }) {
  const t = useTranslations("admin.payouts");
  const errors = useTranslations("errors");
  const [data, setData] = useState<AdminPayouts | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [includeDemo, setIncludeDemo] = useState(false);
  const write = useAdminWrite();
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);
  const money = (amount: number) => formatColones(locale, amount);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await apiFetch<AdminPayouts>(withDemo("/api/v1/admin/payouts", includeDemo), {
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
  }, [includeDemo, checkAccess]);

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

  const status = (host: AdminPayoutHost) => (
    <span className={payoutStatusClass(host.status)}>
      {t(`status.${host.status}`, {
        business: host.waitingFor ?? "",
        month: host.rollsTo ? formatMonthName(locale, host.rollsTo) : "",
      })}
    </span>
  );
  const details = (host: AdminPayoutHost) => host.hint ?? t("noDetails");
  const askButton = (host: AdminPayoutHost) =>
    host.status === "missing_details" && !host.demo ? (
      <div className="row-actions">
        {host.detailsRequestedAt ? (
          <span className="muted">
            {t("requested", {
              date: formatShortDay(locale, costaRicaToday(new Date(host.detailsRequestedAt))),
            })}
          </span>
        ) : (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void requestDetails(host)}
          >
            {t("requestDetails")}
            <span className="visually-hidden"> {host.name}</span>
          </button>
        )}
      </div>
    ) : null;

  const batch = data?.pendingBatch ?? null;
  const batchTotal = batch ? batch.payouts.reduce((sum, payout) => sum + payout.amountCrc, 0) : 0;
  const changed = batch ? batch.payouts.filter((payout) => payout.detailsChanged) : [];

  return (
    <section aria-labelledby="payouts-title">
      <PageHeader title={t("title")} titleId="payouts-title" help={t("help")} />
      <AdminFilters includeDemo={includeDemo} onIncludeDemo={setIncludeDemo} />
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
          <p className="muted">{t("payoutOn", { date: formatLongDay(locale, data.payoutOn) })}</p>
          <StatTiles>
            {(["ready", "waiting", "rollsOver"] as const).map((key) => (
              <StatTile
                key={key}
                label={t(`tiles.${key}`, { count: data.tiles[key].count })}
                value={money(data.tiles[key].amountCrc)}
              />
            ))}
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
                    {t("title")}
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
                        <th scope="row">
                          {host.name} {host.demo ? <DemoBadge /> : null}
                        </th>
                        <td>{details(host)}</td>
                        <td className="num">{host.purchases}</td>
                        <td className="num">{money(host.amountCrc)}</td>
                        <td>{status(host)}</td>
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
                      <p className="ledger-row-name">
                        {host.name} {host.demo ? <DemoBadge /> : null}
                      </p>
                      <p className="muted">
                        {t("rowSummary", {
                          details: details(host),
                          purchases: host.purchases,
                          amount: money(host.amountCrc),
                        })}
                      </p>
                      {status(host)}
                    </div>
                    {askButton(host)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {batch ? (
            <section className="card" aria-labelledby="payouts-batch">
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
                  className="button"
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
          ) : (
            <div className="actions">
              <button
                type="button"
                className="button"
                disabled={busy || data.tiles.ready.count === 0}
                aria-describedby="payouts-export-help"
                onClick={() => void exportList()}
              >
                {t("export")}
              </button>
              <p className="muted" id="payouts-export-help">
                {t("exportHelp")}
              </p>
            </div>
          )}
          <section className="card" aria-labelledby="payouts-batches">
            <h2 id="payouts-batches">{t("batches.title")}</h2>
            {data.batches.length === 0 ? <p className="muted">{t("batches.none")}</p> : null}
            {data.batches.length > 0 ? (
              <ul>
                {data.batches.map((closed) => {
                  const paid = closed.payouts.filter((payout) => payout.status === "paid");
                  return (
                    <li key={closed.id}>
                      {t("batches.row", {
                        date: formatLongDay(locale, closed.payoutOn),
                        count: paid.length,
                        amount: money(paid.reduce((sum, payout) => sum + payout.amountCrc, 0)),
                      })}{" "}
                      {closed.demo ? <DemoBadge /> : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        </>
      ) : null}
      <section className="card" aria-labelledby="payouts-rules">
        <h2 id="payouts-rules">{t("rulesTitle")}</h2>
        <p>{t("rulesBody")}</p>
      </section>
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
