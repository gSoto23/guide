"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ProviderPurchases, ProviderPurchaseView } from "@guidesk/contracts";
import { addDays } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { formatColones, formatShortDay, formatTime } from "@/lib/provider/format";
import { refusalKey } from "@/lib/provider/purchase";
import { Segmented } from "../segmented";
import { CorrectionSheet } from "./correction-sheet";
import { PendingRows } from "./pending-rows";
import { useProvider } from "./provider-context";
import { useQueue } from "./queue-context";

type Days = { today: ProviderPurchases; yesterday: ProviderPurchases | null };
type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; days: Days };
type Tab = "purchases" | "redemptions";

/**
 * Compras (spec 029 P3, FR-022, FR-037; spec 039 mockups): «Registradas | Canjes», the validations
 * still waiting for their purchase, the purchases still on the phone (US4, FR-027), and the day's
 * purchases with its sales. A Dueño also sees yesterday's; a Caja sees the business's today only
 * (FR-035, AC-SEC-002). A purchase can be corrected or cancelled for 30 minutes by whoever
 * registered it or a Dueño; one without a receipt photo says «Sin foto» (FR-030).
 */
export function PurchasesPage() {
  const t = useTranslations("provider.purchases");
  const provider = useTranslations("provider");
  const { business, contactEmail } = useProvider();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("purchases");
  const { sent } = useQueue();
  const owner = business.role === "owner";

  const load = useCallback(async () => {
    try {
      const today = await apiFetch<ProviderPurchases>(
        businessPath(business.businessId, "/purchases"),
      );
      const yesterday = owner
        ? await apiFetch<ProviderPurchases>(
            businessPath(business.businessId, `/purchases?day=${addDays(today.day, -1)}`),
          )
        : null;
      setState({ kind: "ready", days: { today, yesterday } });
    } catch {
      setState({ kind: "error" });
    }
  }, [business.businessId, owner]);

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

  const { today, yesterday } = state.days;
  const days = yesterday ? [today, yesterday] : [today];
  const pending = today.pendingValidations;
  return (
    <div className="provider-purchases">
      <h1>{t("title")}</h1>
      <Segmented<Tab>
        label={t("title")}
        options={[
          { key: "purchases", name: t("tabs.purchases") },
          { key: "redemptions", name: t("tabs.redemptions") },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "purchases" ? (
        <div className="provider-purchases-columns">
          <div className="provider-purchases-side">
            {pending.length > 0 ? (
              <section aria-labelledby="purchases-pending">
                <h2 id="purchases-pending" className="provider-section-title">
                  {t("pending")} <span className="provider-count">{pending.length}</span>
                </h2>
                <PendingRows items={pending} />
              </section>
            ) : null}
            <QueuedList />
          </div>
          <div className="provider-purchases-days">
            {days.map((data, index) => (
              <PurchaseDay
                key={data.day}
                data={data}
                title={index === 0 ? t("today") : t("yesterday")}
                onChanged={() => void load()}
              />
            ))}
          </div>
        </div>
      ) : days.every((data) => data.redemptions.length === 0) ? (
        // Spec 041 FR-028: no redemptions on any day shown says so once, not under each day.
        <p className="card muted">{t("noRedemptions")}</p>
      ) : (
        <div className="provider-purchases-days">
          {days.map((data, index) => (
            <RedemptionDay
              key={data.day}
              data={data}
              title={index === 0 ? t("today") : t("yesterday")}
            />
          ))}
        </div>
      )}
      {contactEmail ? (
        <ReportLink contactEmail={contactEmail} day={today.day} />
      ) : (
        <p className="provider-foot">{t("reportFallback")}</p>
      )}
    </div>
  );
}

/** A day's purchases: «Hoy ₡46 500», then each with its time, points and what is left to do. */
function PurchaseDay({
  data,
  title,
  onChanged,
}: {
  data: ProviderPurchases;
  title: string;
  onChanged: () => void;
}) {
  const t = useTranslations("provider.purchases");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const [editing, setEditing] = useState<ProviderPurchaseView | null>(null);
  const id = `purchases-${data.day}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="provider-section-title provider-day-title">
        <span>{title}</span>
        <span className="provider-day-total">{formatColones(locale, data.totals.salesCrc)}</span>
      </h2>
      {data.purchases.length === 0 ? (
        <p className="card muted">{t("none")}</p>
      ) : (
        <ul className="card provider-list">
          {data.purchases.map((item) => (
            <li
              key={item.purchaseId}
              className={`provider-list-row${item.cancelled ? " is-cancelled" : ""}`}
            >
              <span className="provider-list-text">
                <span className="provider-amount">{formatColones(locale, item.totalCrc)}</span>
                <span className="provider-list-detail">
                  {formatTime(locale, item.deviceTime, business.timeZone)}
                  {item.cancelled ? null : ` · ${provider("points", { count: item.points })}`}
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
                        {t("invoice")}
                      </a>
                    </>
                  ) : null}
                </span>
              </span>
              {item.cancelled ? (
                <span className="badge badge-neutral">{t("cancelled")}</span>
              ) : null}
              {!item.cancelled && !item.hasPhoto ? (
                <span className="badge badge-waiting">{t("noPhoto")}</span>
              ) : null}
              {item.correctableUntil ? (
                <button
                  type="button"
                  className="button button-secondary button-small"
                  aria-haspopup="dialog"
                  onClick={() => setEditing(item)}
                >
                  {t("correct")}
                  <span className="visually-hidden">
                    {" "}
                    {t("correctWhich", {
                      amount: formatColones(locale, item.totalCrc),
                      time: formatTime(locale, item.deviceTime, business.timeZone),
                    })}
                  </span>
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <CorrectionSheet
          purchase={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      ) : null}
    </section>
  );
}

/** A day's redemptions: the code, the souvenirs and the points they took. */
function RedemptionDay({ data, title }: { data: ProviderPurchases; title: string }) {
  const t = useTranslations("provider.purchases");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const id = `redemptions-${data.day}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="provider-section-title">
        {title}
      </h2>
      {data.redemptions.length === 0 ? (
        <p className="card muted">{t("noRedemptions")}</p>
      ) : (
        <ul className="card provider-list">
          {data.redemptions.map((item) => (
            <li key={item.redemptionId} className="provider-list-row">
              <span className="provider-list-text">
                <span className="provider-amount">
                  {item.items.map((souvenir) => souvenir.name).join(", ")}
                </span>
                <span className="provider-list-detail">
                  {formatTime(locale, item.createdAt, business.timeZone)} ·{" "}
                  <span className="provider-code-text">{item.code}</span>
                </span>
              </span>
              <span className="provider-list-value">
                {provider("points", { count: item.points })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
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
    <section aria-labelledby="purchases-queued">
      <h2 id="purchases-queued" className="provider-section-title">
        {t("queueTitle")} <span className="provider-count">{mine.length}</span>
      </h2>
      <ul className="card provider-list">
        {mine.map((item) => (
          <li key={item.validationId} className="provider-list-row">
            <span className="provider-list-text">
              <span className="provider-amount">{formatColones(locale, item.totalCrc)}</span>
              <span className="provider-list-detail">
                {t("queueRow", { time: formatTime(locale, item.deviceTime, business.timeZone) })}
                {" · "}
                <span className="provider-code-text">{item.code}</span>
              </span>
              {item.state === "refused" ? (
                <span className="provider-refused">
                  {t("refused", { reason: form(refusalKey(item.reason ?? "")) })}
                </span>
              ) : null}
            </span>
            {item.state === "refused" ? (
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => void discard(item.validationId)}
              >
                {t("discard")}
              </button>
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
 * FR-037: «¿Una compra mal registrada? Avísale a Guidesk» opens the business's own mail app to
 * Guidesk's contact address with the business and the day in the subject; Guidesk stores nothing
 * from it.
 */
function ReportLink({ contactEmail, day }: { contactEmail: string; day: string }) {
  const t = useTranslations("provider.purchases");
  const { locale, business } = useProvider();
  const subject = t("reportSubject", {
    business: business.name,
    date: formatShortDay(locale, day),
  });
  return (
    <p className="provider-foot">
      <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}`}>{t("report")}</a>
    </p>
  );
}
