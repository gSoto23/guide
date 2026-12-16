"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { CardSaveStart, PlanSummary } from "@guidesk/contracts";
import { takeCardResult } from "@/lib/plan";
import { problemOf, type WorkspaceApi } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useConfirm } from "../confirm-dialog";

type Message = { ok: boolean; text: string };

/**
 * The account's card on «Plan» (spec 034b US1). The owner types it on the gateway's page, never
 * here, and comes back with the result in the address, which is then cleaned. Admins see the brand
 * and the last four digits only.
 */
export function PaymentCard({
  api,
  locale,
  billing,
  onChanged,
}: {
  api: WorkspaceApi;
  locale: string;
  billing: PlanSummary["billing"];
  /** The card was removed: the summary is read again. */
  onChanged: () => void;
}) {
  const t = useTranslations("plan.card");
  const errors = useTranslations("errors");
  const confirm = useConfirm();
  const { run, dialog } = useStepUp();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const { card, canManage } = billing;

  useEffect(() => {
    const result = takeCardResult(window.location, window.history);
    if (result) setMessage({ ok: result === "saved", text: t(result) });
  }, [t]);

  const failed = (error: unknown) => {
    const code = problemOf(error)?.code ?? "internal_error";
    setMessage({ ok: false, text: errors.has(code) ? errors(code) : errors("internal_error") });
  };

  async function add() {
    setBusy(true);
    setMessage(null);
    try {
      const start = await run(() => api.post<CardSaveStart>("/billing/card-saves", { locale }));
      if (start) {
        // Still busy: the browser is leaving for the gateway.
        window.location.assign(start.url);
        return;
      }
    } catch (error) {
      failed(error);
    }
    setBusy(false);
  }

  async function remove() {
    const sure = await confirm({
      title: t("removeTitle"),
      body: t("removeBody"),
      action: t("remove"),
      danger: true,
    });
    if (!sure) return;
    setBusy(true);
    setMessage(null);
    try {
      const removed = await run(() => api.delete("/billing/card").then(() => true));
      if (removed) {
        setMessage({ ok: true, text: t("removed") });
        onChanged();
      }
    } catch (error) {
      failed(error);
    }
    setBusy(false);
  }

  return (
    <>
      <h2>{t("title")}</h2>
      <p>
        {card ? (
          <strong>{t("value", { last4: card.last4, brand: card.brand })}</strong>
        ) : (
          <span className="muted">{t("none")}</span>
        )}
        {card?.expiresMonth ? (
          <span className="muted">
            {" · "}
            {t("expires", { month: card.expiresMonth.split("-").reverse().join("/") })}
          </span>
        ) : null}
      </p>
      {canManage ? (
        <>
          <div className="actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => void add()}
            >
              {card ? t("change") : t("add")}
            </button>
            {card && billing.canRemoveCard ? (
              <button
                type="button"
                className="button button-quiet"
                disabled={busy}
                onClick={() => void remove()}
              >
                {t("remove")}
              </button>
            ) : null}
          </div>
          <p className="muted">
            {card && !billing.canRemoveCard ? `${t("keep")} ` : ""}
            {t("safe")}
          </p>
        </>
      ) : (
        <p className="muted">{t("ownerOnly")}</p>
      )}
      <p
        role="status"
        className={
          message ? `alert ${message.ok ? "alert-success" : "alert-error"}` : "visually-hidden"
        }
      >
        {message?.text}
      </p>
      {dialog}
    </>
  );
}
