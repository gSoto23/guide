"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanCardView, PlanSummary } from "@guidesk/contracts";
import { close, Icon, plus, type IconData } from "@guidesk/ui";
import { formatDay, packsLastUntil } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";
import { Modal } from "../modal";

const MINUS: IconData = [{ d: "M5 12h14" }];

/**
 * «Comprar respuestas» (spec 039, drawings 24 and 25): how many packs, what they give, until when,
 * the card and what is paid today. A sheet on a phone, a dialog from 600 px. Paying closes it: the
 * purchase, its step-up and its result happen on the page (`onPay`), so a passkey picker never sits
 * behind it. Only the simulated gateway sells packs, and the dialog says nothing is charged.
 */
export function BuyPacksDialog({
  locale,
  offer,
  card,
  onPay,
  onClose,
}: {
  locale: string;
  offer: PlanSummary["packs"];
  card: PlanCardView;
  onPay: (packs: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations("plan.buy");
  const cards = useTranslations("plan.card");
  const id = useId();
  const [count, setCount] = useState(1);
  const amount = formatUsd(locale, count * offer.priceCents);
  const rows: [string, string][] = [
    [t("get"), t("replies", { count: count * offer.replies })],
    [t("until"), formatDay(locale, packsLastUntil(new Date()).toISOString())],
    [t("card"), cards("value", { brand: card.brand || cards("title"), last4: card.last4 })],
    [t("today"), amount],
  ];
  return (
    <Modal titleId={`${id}-title`} className="plan-buy" onClose={onClose}>
      <div className="sheet-head">
        <h2 id={`${id}-title`} tabIndex={-1}>
          {t("title")}
        </h2>
        <button type="button" className="plan-buy-close" aria-label={t("close")} onClick={onClose}>
          <Icon data={close} />
        </button>
      </div>
      <div className="plan-buy-packs" role="group" aria-labelledby={`${id}-packs`}>
        <p className="plan-line">
          <strong id={`${id}-packs`}>{t("packs", { replies: offer.replies })}</strong>
          <span className="muted">
            {t("each", { amount: formatUsd(locale, offer.priceCents) })}
          </span>
        </p>
        <div className="plan-stepper">
          <button
            type="button"
            aria-label={t("less")}
            disabled={count <= 1}
            onClick={() => setCount((current) => Math.max(1, current - 1))}
          >
            <Icon data={MINUS} />
          </button>
          <output aria-live="polite">
            <span aria-hidden="true">{count}</span>
            <span className="visually-hidden">{t("count", { count })}</span>
          </output>
          <button
            type="button"
            aria-label={t("more")}
            disabled={count >= offer.maxPerPurchase}
            onClick={() => setCount((current) => Math.min(offer.maxPerPurchase, current + 1))}
          >
            <Icon data={plus} />
          </button>
        </div>
      </div>
      <dl className="plan-buy-sum">
        {rows.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="muted plan-buy-note">{t("simulated")}</p>
      <button type="button" className="button button-primary" onClick={() => onPay(count)}>
        {t("pay", { amount })}
      </button>
    </Modal>
  );
}
