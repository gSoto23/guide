"use client";

import { useTranslations } from "next-intl";
import type { ProviderPendingValidation } from "@guidesk/contracts";
import { DayTime } from "./day-time";
import { useProvider } from "./provider-context";
import { purchaseHref } from "@/lib/provider/purchase";

/** A validated code to register: the code, when, and «Registrar» (a full page load, C18). */
export function PendingRows({ items }: { items: readonly ProviderPendingValidation[] }) {
  const t = useTranslations("provider.validate");
  const { locale } = useProvider();
  return (
    <ul className="card provider-list">
      {items.map((item) => (
        <li key={item.validationId} className="provider-list-row">
          <span className="provider-list-text">
            <span className="provider-code-text">{item.code}</span>
            <span className="provider-list-detail">
              <DayTime iso={item.createdAt} />
            </span>
          </span>
          <a
            className="button button-tint button-small"
            href={purchaseHref(locale, item.code, item.validationId)}
          >
            {t("register")}
            <span className="visually-hidden"> {item.code}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
