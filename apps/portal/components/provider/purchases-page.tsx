"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { ProviderPurchases, ProviderPurchaseView } from "@guidesk/contracts";
import { ApiError, apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { correctableUntil } from "@guidesk/domain";
import { formatColones, formatLongDay, formatShortDay, formatTime } from "@/lib/provider/format";
import { cancelPurchase, correctPurchase, parseColones } from "@/lib/provider/purchase";
import { InvoicePhotoInput, type InvoicePhoto } from "./invoice-photo-input";
import { useProvider } from "./provider-context";
import { refusalMessage } from "./purchase-form";
import { useQueue } from "./queue-context";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: ProviderPurchases };

/**
 * Compras (spec 029 P3, FR-022, FR-037): today's purchases by the phone's time in the business's
 * zone, the validations still waiting for one, the day's totals and commission. A purchase can be
 * corrected or cancelled for 30 minutes by whoever registered it or a Dueño; after that,
 * «¿Una compra mal registrada? Avísale a Guidesk». The purchases still on the phone come first
 * (US4, FR-027).
 */
export function PurchasesPage() {
  const t = useTranslations("provider.purchases");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [editing, setEditing] = useState<string | null>(null);
  const { sent } = useQueue();

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<ProviderPurchases>(
        businessPath(business.businessId, "/purchases"),
      );
      setState({ kind: "ready", data });
    } catch {
      setState({ kind: "error" });
    }
  }, [business.businessId]);

  useEffect(() => {
    void load();
  }, [load, sent]);

  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {t("title")}…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="card" role="alert">
        <p>{t("loadFailed")}</p>
        <button type="button" className="button button-secondary" onClick={() => void load()}>
          {provider("gate.retry")}
        </button>
      </div>
    );
  }

  const { data } = state;
  const live = data.purchases.filter((item) => !item.cancelled);
  const now = Date.now();
  const time = (iso: string) => formatTime(locale, iso, business.timeZone);
  return (
    <div className="provider-purchases">
      <header className="provider-purchases-header">
        <h1>{t("title")}</h1>
        <p className="muted">{t("today", { date: formatLongDay(locale, data.day) })}</p>
      </header>

      <div className="provider-purchases-columns">
        <div>
          <QueuedList />
          <section className="card" aria-labelledby="purchases-pending">
            <h2 id="purchases-pending">{t("pending")}</h2>
            {data.pendingValidations.length === 0 ? (
              <p className="muted">—</p>
            ) : (
              <ul className="provider-rows">
                {data.pendingValidations.map((item) => (
                  <li key={item.validationId}>
                    <span className="provider-result-code">{item.code}</span>
                    <span className="muted">{t("pendingRow", { time: time(item.createdAt) })}</span>
                    {/* A full page load, so the purchase page's geolocation policy applies (C18). */}
                    <a
                      href={`/${locale}/provider/validate/${encodeURIComponent(item.code)}/purchase?v=${item.validationId}`}
                    >
                      {t("registerLink")}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div>
          <section className="card" aria-labelledby="purchases-registered">
            <h2 id="purchases-registered">{t("registered", { count: live.length })}</h2>
            {data.purchases.length === 0 ? <p className="muted">{t("none")}</p> : null}
            <ul className="provider-rows">
              {data.purchases.map((item) => (
                <li key={item.purchaseId} className={item.cancelled ? "is-cancelled" : undefined}>
                  <span className="provider-result-code">{item.code}</span>
                  <span>
                    {t("row", {
                      amount: formatColones(locale, item.totalCrc),
                      time: time(item.deviceTime),
                    })}
                    {item.hasInvoice ? (
                      <>
                        {" · "}
                        <a
                          href={businessPath(
                            business.businessId,
                            `/purchases/${item.purchaseId}/invoice`,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t("withInvoice")}
                        </a>
                      </>
                    ) : null}
                  </span>
                  {item.cancelled ? (
                    <span className="provider-badge">{t("cancelled")}</span>
                  ) : (
                    <span className="muted">
                      {t("points", { points: provider("points", { count: item.points }) })}
                    </span>
                  )}
                  {item.correctableUntil ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      aria-expanded={editing === item.purchaseId}
                      onClick={() =>
                        setEditing(editing === item.purchaseId ? null : item.purchaseId)
                      }
                    >
                      {t("correct")}
                    </button>
                  ) : null}
                  {!item.cancelled &&
                  correctableUntil(new Date(item.receivedAt)).getTime() <= now ? (
                    <ReportLink purchase={item} />
                  ) : null}
                  {editing === item.purchaseId ? (
                    <CorrectionSheet
                      purchase={item}
                      onClose={() => setEditing(null)}
                      onSaved={() => {
                        setEditing(null);
                        void load();
                      }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="provider-totals">
              <span>{t("dayTotal", { amount: formatColones(locale, data.totals.salesCrc) })}</span>
              <span>
                {t("dayCommission", { amount: formatColones(locale, data.totals.commissionCrc) })}
              </span>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

/** «Por enviar» (FR-027): this business's purchases on the phone; a refused one can be discarded. */
function QueuedList() {
  const t = useTranslations("provider.purchases");
  const form = useTranslations("provider.purchase");
  const { locale, business } = useProvider();
  const { records, sending, sendNow, discard } = useQueue();
  const mine = records.filter((item) => item.businessId === business.businessId);
  if (mine.length === 0) return null;
  return (
    <section className="card" aria-labelledby="purchases-queued">
      <h2 id="purchases-queued">{t("queueTitle", { count: mine.length })}</h2>
      <ul className="provider-rows">
        {mine.map((item) => (
          <li key={item.validationId}>
            <span className="provider-result-code">{item.code}</span>
            <span>
              {t("queueRow", {
                amount: formatColones(locale, item.totalCrc),
                time: formatTime(locale, item.deviceTime, business.timeZone),
              })}
            </span>
            {item.state === "refused" ? (
              <>
                <span className="provider-refused">
                  {t("refused", { reason: refusalMessage(item.reason ?? "", form) })}
                </span>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => void discard(item.validationId)}
                >
                  {t("discard")}
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {mine.some((item) => item.state === "waiting") ? (
        <button
          type="button"
          className="button button-primary"
          disabled={sending}
          onClick={() => void sendNow()}
        >
          {t("sendNow")}
        </button>
      ) : null}
    </section>
  );
}

/**
 * FR-037: once a purchase's window has closed, an email to Guidesk from the business's own mail
 * app with the code and the date; Guidesk stores nothing from it.
 */
function ReportLink({ purchase }: { purchase: ProviderPurchaseView }) {
  const t = useTranslations("provider.purchases");
  const { locale, business, contactEmail } = useProvider();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: business.timeZone }).format(
    new Date(purchase.deviceTime),
  );
  if (!contactEmail) return <p className="muted provider-report">{t("reportFallback")}</p>;
  const subject = t("reportSubject", { code: purchase.code, date: formatShortDay(locale, day) });
  return (
    <a
      className="provider-report"
      href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}`}
    >
      {t("report")}
    </a>
  );
}

/**
 * The correction sheet (FR-020): a new total, a new photo, or the cancellation, which takes the
 * guest's points back and returns the code to «Validados sin registrar».
 */
function CorrectionSheet({
  purchase,
  onClose,
  onSaved,
}: {
  purchase: ProviderPurchaseView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("provider.purchases");
  const form = useTranslations("provider.purchase");
  const { locale, business } = useProvider();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [total, setTotal] = useState(String(purchase.totalCrc));
  const [photo, setPhoto] = useState<InvoicePhoto | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => heading.current?.focus(), []);

  function failure(error: unknown) {
    const code = error instanceof ApiError ? error.problem.code : "network";
    setMessage(code === "correction_closed" ? t("closed") : form("failed"));
    setBusy(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const totalCrc = parseColones(total);
    if (totalCrc === null) {
      setMessage(form("totalRange"));
      return;
    }
    const change = {
      ...(totalCrc === purchase.totalCrc ? {} : { totalCrc }),
      ...(photo ? { photo: photo.blob } : {}),
    };
    if (change.totalCrc === undefined && !change.photo) {
      onClose();
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await correctPurchase(business.businessId, purchase, change);
      onSaved();
    } catch (error) {
      failure(error);
    }
  }

  async function cancel() {
    setBusy(true);
    setMessage(null);
    try {
      await cancelPurchase(business.businessId, purchase.purchaseId);
      onSaved();
    } catch (error) {
      failure(error);
    }
  }

  return (
    <div
      className="card provider-sheet"
      role="dialog"
      aria-modal="false"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
        {t("correctTitle")}
      </h2>
      {purchase.correctableUntil ? (
        <p className="muted">
          {t("correctUntil", {
            time: formatTime(locale, purchase.correctableUntil, business.timeZone),
          })}
        </p>
      ) : null}
      <form onSubmit={(event) => void save(event)} noValidate>
        <label htmlFor={`${id}-total`}>{form("total")}</label>
        <div className="provider-money-input">
          <span aria-hidden="true">₡</span>
          <input
            id={`${id}-total`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            value={total}
            onChange={(event) => setTotal(event.target.value)}
          />
        </div>
        <InvoicePhotoInput
          photo={photo}
          onPhoto={setPhoto}
          error={null}
          locale={locale}
          timeZone={business.timeZone}
        />
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? t("saving") : t("save")}
          </button>
          <button type="button" className="button button-secondary" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </form>
      {confirming ? (
        <div className="alert alert-warning" role="alert">
          <p>{t("cancelConfirm")}</p>
          <div className="actions">
            <button
              type="button"
              className="button button-danger"
              disabled={busy}
              onClick={() => void cancel()}
            >
              {t("cancelYes")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setConfirming(false)}
            >
              {t("close")}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="button-link provider-cancel"
          onClick={() => setConfirming(true)}
        >
          {t("cancelPurchase")}
        </button>
      )}
    </div>
  );
}
