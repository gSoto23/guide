"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { CardSaveStart, PlanSummary } from "@guidesk/contracts";
import { takeCardResult } from "@/lib/plan";
import { problemOf, type WorkspaceApi } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useConfirm } from "../confirm-dialog";
import type { SectionNotice } from "./section-message";

/**
 * The account's card on «Plan» (spec 034b US1), at the foot of «Total al mes» (spec 039). The owner
 * types it on the gateway's page, never here, and comes back with the result in the address, which
 * is then cleaned. Admins see the brand and the last four digits only. What happened shows at the
 * top of the page (`onMessage`).
 */
export function PaymentCard({
  api,
  locale,
  billing,
  onMessage,
  onChanged,
}: {
  api: WorkspaceApi;
  locale: string;
  billing: PlanSummary["billing"];
  onMessage: (message: SectionNotice | null) => void;
  /** The card was removed: the summary is read again. */
  onChanged: () => void;
}) {
  const t = useTranslations("plan.card");
  const errors = useTranslations("errors");
  const confirm = useConfirm();
  const { run, dialog } = useStepUp();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const { card, canManage } = billing;

  useEffect(() => {
    const result = takeCardResult(window.location, window.history);
    if (result) onMessage({ kind: result === "saved" ? "success" : "error", text: t(result) });
  }, [t, onMessage]);

  const failed = (error: unknown) => {
    const code = problemOf(error)?.code ?? "internal_error";
    onMessage({
      kind: "error",
      text: errors.has(code) ? errors(code) : errors("internal_error"),
    });
  };

  async function add() {
    setBusy(true);
    onMessage(null);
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
    onMessage(null);
    try {
      const removed = await run(() => api.delete("/billing/card").then(() => true));
      if (removed) {
        onMessage({ kind: "success", text: t("removed") });
        onChanged();
      }
    } catch (error) {
      failed(error);
    }
    setBusy(false);
  }

  // «Cambiar» says which card it changes (WCAG 2.4.6) without a name other than its words.
  return (
    <div className="plan-figure-foot">
      <p className="plan-line">
        <strong id={`${id}-card`}>
          {card ? t("value", { last4: card.last4, brand: card.brand || t("title") }) : t("none")}
        </strong>
        {card?.expiresMonth ? (
          <span className="muted">
            {t("expires", { month: card.expiresMonth.split("-").reverse().join("/") })}
          </span>
        ) : null}
      </p>
      {canManage ? (
        <div className="plan-payment-actions">
          <button
            type="button"
            className="button button-secondary"
            aria-describedby={`${id}-card`}
            disabled={busy}
            onClick={() => void add()}
          >
            {card ? t("change") : t("add")}
          </button>
          {card && billing.canRemoveCard ? (
            <button
              type="button"
              className="button button-danger-quiet"
              aria-describedby={`${id}-card`}
              disabled={busy}
              onClick={() => void remove()}
            >
              {t("remove")}
            </button>
          ) : null}
        </div>
      ) : null}
      {dialog}
    </div>
  );
}
