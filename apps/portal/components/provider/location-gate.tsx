"use client";

import { useTranslations } from "next-intl";

export type LocationState =
  | { kind: "checking" }
  | { kind: "ask" }
  | { kind: "locating" }
  | { kind: "ready" }
  | { kind: "blocked"; reason: "denied" | "unavailable" | "timeout" };

/**
 * The location a purchase needs (spec 029 C18, FR-017): asked once with its reason; when it is
 * denied, unavailable or too slow, «Registrar compra» stays blocked and this says how to turn it
 * on in iPhone and Android, with «Reintentar». The amount and the photo stay filled in.
 */
export function LocationGate({
  state,
  onRequest,
}: {
  state: LocationState;
  onRequest: () => void;
}) {
  const t = useTranslations("provider.purchase");
  if (state.kind === "ask") {
    return (
      <div className="alert alert-info provider-location">
        <p>{t("locationAsk")}</p>
        <button type="button" className="button button-secondary" onClick={onRequest}>
          {t("locationAllow")}
        </button>
      </div>
    );
  }
  if (state.kind === "locating") {
    return (
      <p className="muted provider-location" role="status">
        {t("locating")}
      </p>
    );
  }
  if (state.kind === "ready") {
    return (
      <p className="muted provider-location" role="status">
        {t("locationReady")}
      </p>
    );
  }
  if (state.kind === "blocked") {
    return (
      <div className="alert alert-warning provider-location" role="alert">
        <p>
          <strong>{t("locationBlocked")}</strong>
        </p>
        <p>{state.reason === "denied" ? t("locationDenied") : t("locationUnavailable")}</p>
        <p>{t("locationIos")}</p>
        <p>{t("locationAndroid")}</p>
        <button type="button" className="button button-secondary" onClick={onRequest}>
          {t("locationRetry")}
        </button>
      </div>
    );
  }
  return null;
}
