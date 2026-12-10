"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { formatPercent } from "@/lib/provider/format";
import { useProvider } from "./provider-context";

/**
 * The welcome (spec 029 P1, FR-004, FR-006): the business, its offer, how it works at the till,
 * the registration notice, the home-screen shortcut and «Empezar a validar». It shows on the first
 * visit and stays reachable at /provider/welcome.
 */
export function ProviderWelcome() {
  const t = useTranslations("provider");
  const router = useRouter();
  const { locale, access, business, refresh } = useProvider();
  const [busy, setBusy] = useState(false);
  const category = t(`shell.categories.${business.category}`);
  const place = business.zoneName
    ? t("shell.place", { category, zone: business.zoneName })
    : category;
  const offer = business.offer;

  async function start() {
    setBusy(true);
    try {
      if (!access.welcomed) {
        await apiFetch(businessPath(business.businessId, "/welcome"), { method: "POST" });
        await refresh();
      }
    } finally {
      setBusy(false);
    }
    router.push(`/${locale}/provider`);
  }

  return (
    <div className="provider-column provider-welcome">
      <header className="provider-welcome-header">
        <h1>{business.name}</h1>
        <p className="muted">{place}</p>
        {business.status === "out" ? null : (
          <p>
            <span className="badge badge-success">{t("welcome.active")}</span>
          </p>
        )}
      </header>

      <section className="card provider-offer" aria-labelledby="provider-offer-title">
        <h2 id="provider-offer-title">{t("welcome.offerTitle")}</h2>
        {offer ? (
          <>
            <p className="provider-offer-discount">
              {t("welcome.discount", { percent: formatPercent(locale, offer.guestDiscountBp) })}
            </p>
            <p>
              {t("welcome.commission", {
                percent: formatPercent(locale, offer.guideskCommissionBp + offer.hostCommissionBp),
              })}
            </p>
            <p className="muted">
              {locale === "en" && offer.conditionEn ? offer.conditionEn : offer.conditionEs}
            </p>
            <p className="muted">{t("welcome.contract")}</p>
          </>
        ) : (
          <p>{t("welcome.noOffer")}</p>
        )}
      </section>

      <section className="card" aria-labelledby="provider-steps-title">
        <h2 id="provider-steps-title">{t("welcome.stepsTitle")}</h2>
        <ol className="provider-steps">
          <li>{t("welcome.step1")}</li>
          <li>{t("welcome.step2")}</li>
          <li>{t("welcome.step3")}</li>
        </ol>
      </section>

      <div className="alert alert-warning">
        <strong>{t("welcome.noticeTitle")}</strong> {t("welcome.noticeBody")}
      </div>

      <section className="card" aria-labelledby="provider-install-title">
        <h2 id="provider-install-title">{t("welcome.installTitle")}</h2>
        <p>{t("welcome.installIos")}</p>
        <p>{t("welcome.installAndroid")}</p>
        <p className="muted">{t("welcome.installNote")}</p>
      </section>

      <button
        type="button"
        className="button button-primary"
        disabled={busy}
        onClick={() => void start()}
      >
        {t("welcome.start")}
      </button>
    </div>
  );
}
